import { describe, expect, it } from 'vitest';
import { gzipSync, strToU8 } from 'fflate';
import { byteaHex, decodeBackup, encodeBackup, fromByteaHex, toChunks, CHUNK_BYTES, type BackupFile } from './backupFile';

const file: BackupFile = {
  kind: 'fairshare-backup',
  v: 1,
  createdAt: '2026-12-13T19:00:00.000Z',
  deviceName: 'Android phone',
  bundle: { app: 'fairshare', schemaVersion: 3, exportedAt: '2026-12-13T19:00:00.000Z', friends: [], friendTransactions: [], groups: [], groupMembers: [], expenses: [] },
};

describe('backup file', () => {
  it('round-trips through gzip', () => {
    expect(decodeBackup(encodeBackup(file))).toEqual(file);
  });
  it('reads a file made the web way (plain gzip of the JSON)', () => {
    expect(decodeBackup(gzipSync(strToU8(JSON.stringify(file))))).toEqual(file);
  });
  it('says so when the bytes are not a backup', () => {
    expect(() => decodeBackup(new Uint8Array([1, 2, 3]))).toThrow('damaged');
    expect(() => decodeBackup(gzipSync(strToU8('{"kind":"other"}')))).toThrow('not a FairShare backup');
  });
  it('splits into chunks and back through hex', () => {
    const big = new Uint8Array(CHUNK_BYTES + 10).map((_, i) => i % 251);
    const parts = toChunks(big).map((c) => fromByteaHex(byteaHex(c)));
    expect(parts).toHaveLength(2);
    expect(Uint8Array.from([...parts[0]!, ...parts[1]!])).toEqual(big);
  });
});
