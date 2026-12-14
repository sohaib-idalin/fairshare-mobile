import type { AttachmentFiles } from '@/data/attachments';

/**
 * The browser's side of files. A browser page has no folder of its own, so a
 * receipt is kept as a data: URL inside its database row, and data files are
 * ordinary downloads.
 */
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

export const attachmentFiles: AttachmentFiles = {
  keep: async (sourceUri) => await toDataUrl(sourceUri),
  remove: async () => {},
};

export function fileSizeOf(uri: string): number {
  if (!uri.startsWith('data:')) return 0;
  return Math.round((uri.length - uri.indexOf(',') - 1) * 0.75);
}

export async function readBase64(uri: string): Promise<string | null> {
  try {
    const url = await toDataUrl(uri);
    return url.slice(url.indexOf(',') + 1);
  } catch {
    return null;
  }
}

export function writeReceipt(_id: string, mime: string, base64: string): string {
  return `data:${mime};base64,${base64}`;
}

export async function saveJsonFile(name: string, text: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readPickedText(asset: { uri: string; file?: { text(): Promise<string> } }): Promise<string> {
  if (asset.file) return await asset.file.text();
  return await (await fetch(asset.uri)).text();
}

/** The browser reports what this site stores in all, database and receipts together. */
export async function storageUse(): Promise<{ dbBytes: number; receiptBytes: number; receiptFiles: number; free: number; total: number }> {
  let used = 0;
  let quota = 0;
  try {
    const est = await navigator.storage?.estimate?.();
    used = est?.usage ?? 0;
    quota = est?.quota ?? 0;
  } catch {
    /* not every browser reports it */
  }
  return { dbBytes: used, receiptBytes: 0, receiptFiles: 0, free: Math.max(0, quota - used), total: quota };
}
