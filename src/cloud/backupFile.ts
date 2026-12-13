import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { ExportBundle } from '@/data/dataio';
import type { Attachment } from '@/domain/types';

/**
 * The cloud backup file, the same as the web app's so either can restore the
 * other's: the "Export all data" bundle plus optional receipts, as gzip JSON.
 * Receipts travel as base64; the phone's file address stays behind.
 */
export type BackupAttachment = Omit<Attachment, 'uri'> & { data: string };

export interface BackupFile {
  kind: 'fairshare-backup';
  v: 1;
  createdAt: string;
  deviceName: string;
  bundle: ExportBundle;
  attachments?: BackupAttachment[];
}

export function encodeBackup(file: BackupFile): Uint8Array {
  return gzipSync(strToU8(JSON.stringify(file)), { level: 6 });
}

export function decodeBackup(gz: Uint8Array): BackupFile {
  let text: string;
  try {
    text = strFromU8(gunzipSync(gz));
  } catch {
    throw new Error('This backup file is damaged.');
  }
  let parsed: Partial<BackupFile>;
  try {
    parsed = JSON.parse(text) as Partial<BackupFile>;
  } catch {
    throw new Error('This backup file is damaged.');
  }
  if (parsed.kind !== 'fairshare-backup' || parsed.v !== 1 || !parsed.bundle) throw new Error('This is not a FairShare backup.');
  return parsed as BackupFile;
}

/** Postgres bytea chunks for when Storage is unavailable (each under 900 KB). */
export const CHUNK_BYTES = 850 * 1024;
export function toChunks(bytes: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_BYTES) out.push(bytes.subarray(i, i + CHUNK_BYTES));
  return out.length ? out : [new Uint8Array()];
}
export const byteaHex = (b: Uint8Array): string => '\\x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function fromByteaHex(s: string): Uint8Array {
  const hex = s.startsWith('\\x') ? s.slice(2) : s;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
