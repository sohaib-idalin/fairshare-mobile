import { describe, expect, it } from 'vitest';
import type { ExportBundle } from '@/data/dataio';
import { byteaHex, CHUNK_BYTES, decodeBackup, encodeBackup, fromBase64, fromByteaHex, toBase64, toChunks, type BackupFile } from './backupFile';

const bundle: ExportBundle = {
  app: 'fairshare',
  schemaVersion: 3,
  exportedAt: '2026-12-11T00:00:00.000Z',
  friends: [],
  friendTransactions: [],
  groups: [],
  groupMembers: [],
  expenses: [],
};

describe('backup file', () => {
  it('round-trips through gzip, with receipts', () => {
    const data = toBase64(new Uint8Array([1, 2, 3, 250]));
    const file: BackupFile = {
      kind: 'fairshare-backup',
      v: 1,
      createdAt: 'now',
      deviceName: 'Pixel',
      bundle,
      attachments: [{ id: 'a1', ownerType: 'expense', ownerId: 'e1', name: 'r.png', mime: 'image/png', size: 4, createdAt: 1, data }],
    };
    const gz = encodeBackup(file);
    expect(gz[0]).toBe(0x1f);
    const back = decodeBackup(gz);
    expect(back.bundle).toEqual(bundle);
    expect(Array.from(fromBase64(back.attachments![0]!.data))).toEqual([1, 2, 3, 250]);
  });

  it('matches the browser base64 for every padding case', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 100]) {
      const bytes = new Uint8Array(len).map((_, i) => (i * 37) % 256);
      const ours = toBase64(bytes);
      expect(ours).toBe(Buffer.from(bytes).toString('base64'));
      expect(Array.from(fromBase64(ours))).toEqual(Array.from(bytes));
    }
  });

  it('rejects damaged or foreign files', () => {
    expect(() => decodeBackup(new Uint8Array([1, 2, 3]))).toThrow('damaged');
    const other = encodeBackup({ hello: 1 } as unknown as BackupFile);
    expect(() => decodeBackup(other)).toThrow('not a FairShare backup');
  });

  it('splits into bytea chunks and back', () => {
    const bytes = new Uint8Array(CHUNK_BYTES * 2 + 10).map((_, i) => i % 256);
    const chunks = toChunks(bytes);
    expect(chunks).toHaveLength(3);
    const joined = chunks.map((c) => fromByteaHex(byteaHex(c)));
    expect(joined.reduce((n, c) => n + c.length, 0)).toBe(bytes.length);
    expect(joined[2]![9]).toBe(bytes[bytes.length - 1]);
  });
});
