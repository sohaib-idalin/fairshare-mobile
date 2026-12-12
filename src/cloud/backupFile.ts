import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { ExportBundle } from '@/data/dataio';
import type { Attachment } from '@/domain/types';

/**
 * The backup file: the same bundle as "Export all data", plus optional
 * receipts, gzip-compressed. The same format as the web app's, so a backup
 * made on one can be restored on the other.
 */
export type BackupAttachment = Omit<Attachment, 'uri'> & { data: string };
export interface BackupFile {
  kind: 'fairshare-backup';
  v: 1;
  createdAt: string;
  deviceName: string;
  bundle: ExportBundle;
  /** Only when "include attachments" is on. The file travels as base64. */
  attachments?: BackupAttachment[];
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + B64[(n >> 6) & 63]! + B64[n & 63]!;
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i]! << 16;
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + '==';
  } else if (rest === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + B64[(n >> 6) & 63]! + '=';
  }
  return out;
}

export function fromBase64(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]!);
    const b = B64.indexOf(clean[i + 1] ?? 'A');
    const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]!) : -1;
    const d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]!) : -1;
    const n = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
    out[o++] = (n >> 16) & 255;
    if (c >= 0) out[o++] = (n >> 8) & 255;
    if (d >= 0) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}

export function encodeBackup(file: BackupFile): Uint8Array {
  return gzipSync(strToU8(JSON.stringify(file)));
}

export function decodeBackup(gz: Uint8Array): BackupFile {
  let text: string;
  try {
    text = strFromU8(gunzipSync(gz));
  } catch {
    throw new Error('This backup file is damaged.');
  }
  const parsed = JSON.parse(text) as Partial<BackupFile>;
  if (parsed.kind !== 'fairshare-backup' || parsed.v !== 1 || !parsed.bundle) throw new Error('This is not a FairShare backup.');
  return parsed as BackupFile;
}

/** Postgres bytea chunks for the no-Storage fallback (each under 900 KB). */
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
