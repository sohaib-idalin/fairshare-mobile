import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { Directory, File, Paths } from 'expo-file-system';
import { uuidv7 } from '@/domain/ids';
import { setAttachmentFileRemover, type PendingAttachment } from '@/data/attachments';

/**
 * Receipts and photos: picked from the camera, the gallery or files, shrunk if
 * they're big pictures, and kept on this phone only (they never sync). On
 * Android/iOS each one is a file in the app's documents folder; on web it's a
 * data: URL stored with the row.
 */

const isWeb = Platform.OS === 'web';
const MAX_SIDE = 1600;

function attachmentsDir(): Directory {
  const dir = new Directory(Paths.document, 'attachments');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function extFor(mime: string, name: string): string {
  const fromName = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1];
  if (fromName) return fromName.toLowerCase();
  if (mime === 'image/png') return 'png';
  if (mime === 'application/pdf') return 'pdf';
  return 'jpg';
}

async function toDataUrl(uri: string): Promise<string> {
  if (uri.startsWith('data:')) return uri;
  const blob = await (await fetch(uri)).blob();
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Could not read the file'));
    r.readAsDataURL(blob);
  });
}

/** Copy a picked file into the app's own storage and describe it. */
async function keep(uri: string, name: string, mime: string, size: number | undefined, width?: number, height?: number): Promise<PendingAttachment> {
  const id = uuidv7();
  let stored: string;
  let bytes = size ?? 0;
  if (isWeb) {
    stored = await toDataUrl(uri);
    if (!bytes) bytes = Math.round((stored.length - stored.indexOf(',') - 1) * 0.75);
  } else {
    const dest = new File(attachmentsDir(), `${id}.${extFor(mime, name)}`);
    await new File(uri).copy(dest);
    stored = dest.uri;
    bytes = dest.size ?? bytes;
  }
  return { id, name, mime, size: bytes, uri: stored, ...(width ? { width } : {}), ...(height ? { height } : {}) };
}

/** Shrink a big photo to at most 1600 px on its long side, as a JPEG. */
async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<{ uri: string; width: number; height: number; mime: string }> {
  const long = Math.max(asset.width, asset.height);
  if (long <= MAX_SIDE && asset.mimeType === 'image/jpeg') return { uri: asset.uri, width: asset.width, height: asset.height, mime: 'image/jpeg' };
  const resize = long > MAX_SIDE ? (asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE }) : null;
  const out = await manipulateAsync(asset.uri, resize ? [{ resize }] : [], { compress: 0.72, format: SaveFormat.JPEG });
  return { uri: out.uri, width: out.width, height: out.height, mime: 'image/jpeg' };
}

export type PickSource = 'camera' | 'library' | 'file';

/** Pick up to `max` items. Returns [] when the person cancels or says no to access. */
export async function pickAttachments(source: PickSource, max: number): Promise<PendingAttachment[]> {
  if (max <= 0) return [];
  if (source === 'file') {
    const res = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], multiple: max > 1, copyToCacheDirectory: true });
    if (res.canceled) return [];
    const out: PendingAttachment[] = [];
    for (const a of res.assets.slice(0, max)) out.push(await keep(a.uri, a.name, a.mimeType ?? 'application/octet-stream', a.size));
    return out;
  }
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return [];
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsMultipleSelection: source === 'library' && max > 1, selectionLimit: max };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled) return [];
  const out: PendingAttachment[] = [];
  for (const a of res.assets.slice(0, max)) {
    const small = await shrink(a);
    const name = a.fileName ?? `Photo ${new Date().toISOString().slice(0, 10)}.jpg`;
    out.push(await keep(small.uri, name.replace(/\.(heic|png|webp)$/i, '.jpg'), small.mime, undefined, small.width, small.height));
  }
  return out;
}

/** Delete files that are no longer referenced. */
export function removeFiles(uris: string[]): void {
  if (isWeb) return;
  for (const uri of uris) {
    try {
      const f = new File(uri);
      if (f.exists) f.delete();
    } catch {
      /* already gone */
    }
  }
}

/** Files picked for a form that was then cancelled. */
export function discardPending(items: PendingAttachment[]): void {
  removeFiles(items.filter((i) => !i.persisted).map((i) => i.uri));
}

let installed = false;
export function installFileRemover(): void {
  if (installed) return;
  installed = true;
  setAttachmentFileRemover(removeFiles);
}
