import { Directory, File, Paths } from 'expo-file-system';
import type { AttachmentFiles } from '@/data/attachments';

/**
 * The phone's side of files: receipts kept in the app's own folder, and data
 * files handed to the share sheet. files.web.ts is the browser's side.
 */
const receipts = () => {
  const folder = new Directory(Paths.document, 'attachments');
  if (!folder.exists) folder.create({ intermediates: true });
  return folder;
};

export const attachmentFiles: AttachmentFiles = {
  keep: async (sourceUri, id) => {
    const target = new File(receipts(), id);
    await new File(sourceUri).copy(target);
    return target.uri;
  },
  remove: async (uri) => {
    const f = new File(uri);
    if (f.exists) f.delete();
  },
};

/** A file's size in bytes, or 0 when it can't be read. */
export function fileSizeOf(uri: string): number {
  try {
    const f = new File(uri);
    return f.exists ? (f.size ?? 0) : 0;
  } catch {
    return 0;
  }
}

/** A kept receipt's bytes as base64, or null when it is gone. */
export async function readBase64(uri: string): Promise<string | null> {
  const f = new File(uri);
  return f.exists ? await f.base64() : null;
}

/** Writes a receipt from a backup into the receipts folder and returns its uri. */
export function writeReceipt(id: string, _mime: string, base64: string): string {
  const target = new File(receipts(), id);
  target.create({ overwrite: true });
  target.write(base64, { encoding: 'base64' });
  return target.uri;
}

/** Saves a JSON file the person keeps: here, through the share sheet. */
export async function saveJsonFile(name: string, text: string, dialogTitle: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(text);
  const Sharing = await import('expo-sharing');
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle, UTI: 'public.json' });
}

/** Reads the text of a file the document picker returned. */
export async function readPickedText(asset: { uri: string }): Promise<string> {
  return await new File(asset.uri).text();
}

/** Bytes used by the database file and the receipts folder. */
export async function storageUse(): Promise<{ dbBytes: number; receiptBytes: number; receiptFiles: number; free: number; total: number }> {
  const dbBytes = ['fairshare.db', 'fairshare.db-wal', 'fairshare.db-shm']
    .map((n) => {
      try {
        return fileSizeOf(new File(Paths.document, 'SQLite', n).uri);
      } catch {
        return 0;
      }
    })
    .reduce((a, b) => a + b, 0);
  let receiptBytes = 0;
  let receiptFiles = 0;
  try {
    const folder = new Directory(Paths.document, 'attachments');
    if (folder.exists) {
      for (const item of folder.list()) {
        if (item instanceof File) {
          receiptFiles += 1;
          receiptBytes += fileSizeOf(item.uri);
        }
      }
    }
  } catch {
    /* an unreadable folder just shows as empty */
  }
  let free = 0;
  let total = 0;
  try {
    free = Paths.availableDiskSpace;
    total = Paths.totalDiskSpace;
  } catch {
    /* not every phone reports it */
  }
  return { dbBytes, receiptBytes, receiptFiles, free, total };
}
