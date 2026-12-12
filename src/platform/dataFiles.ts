import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import type { Attachment } from '@/domain/types';
import type { BackupAttachment } from '@/cloud/backupFile';

/**
 * Files that leave or enter the app: data exports and imports, and receipts
 * carried inside a backup. On web these are browser downloads and data: URLs;
 * on Android/iOS they are files in the app's folders, handed to the share sheet.
 */
const isWeb = Platform.OS === 'web';

/** Save text as a file the person keeps: a download on web, the share sheet on a phone. */
export async function saveTextFile(name: string, text: string, mime = 'application/json'): Promise<void> {
  if (isWeb) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    return;
  }
  const dir = new Directory(Paths.cache, 'exports');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: 'Save your FairShare data', UTI: 'public.json' });
}

/** Let the person pick a JSON file and read it. Null when they cancel. */
export async function pickTextFile(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
  const asset = res.canceled ? undefined : res.assets[0];
  if (!asset) return null;
  if (isWeb) {
    if (asset.file) return await asset.file.text();
    return await (await fetch(asset.uri)).text();
  }
  return await new File(asset.uri).text();
}

/** A receipt's bytes as base64, for a backup. */
export async function attachmentData(att: Attachment): Promise<string> {
  if (att.uri.startsWith('data:')) return att.uri.slice(att.uri.indexOf(',') + 1);
  return await new File(att.uri).base64();
}

/** Turn backed-up receipts back into stored attachments. */
export function attachmentFromBackup({ data, ...meta }: BackupAttachment): Attachment {
  if (isWeb) return { ...meta, uri: `data:${meta.mime};base64,${data}` };
  const dir = new Directory(Paths.document, 'attachments');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const ext = /\.([a-z0-9]{1,5})$/i.exec(meta.name)?.[1]?.toLowerCase() ?? (meta.mime === 'application/pdf' ? 'pdf' : meta.mime === 'image/png' ? 'png' : 'jpg');
  const file = new File(dir, `${meta.id}.${ext}`);
  if (file.exists) file.delete();
  file.create();
  file.write(data, { encoding: 'base64' });
  return { ...meta, uri: file.uri };
}
