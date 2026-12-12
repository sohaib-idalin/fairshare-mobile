/**
 * UUIDv7 generator (time-ordered) — no external dependency.
 * Layout: 48-bit big-endian Unix ms timestamp, version (7), 12 random bits,
 * variant (10), 62 random bits. IDs are lexicographically sortable by creation
 * time, which keeps Dexie indexes and sync ordering cheap.
 */
function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(b);
  } else {
    for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
  }
  return b;
}

// Monotonic counter (RFC 9562, method 1): IDs made in the same millisecond still
// sort in the order they were made. Group members are created together in one
// call, and their id order is the member order — which decides who absorbs a
// split's rounding remainder — so it must follow creation order, not chance.
let lastMs = -1;
let seq = 0;

export function uuidv7(nowMs: number = Date.now()): string {
  const bytes = randomBytes(16);
  let ms = nowMs;
  let counter: number;
  if (ms > lastMs) {
    lastMs = ms;
    counter = seq = (bytes[7]! | ((bytes[6]! & 0x07) << 8)); // random start, top bit clear for headroom
  } else {
    // Same millisecond (or the clock stepped back): keep counting from the last id.
    ms = lastMs;
    seq += 1;
    if (seq > 0xfff) {
      lastMs += 1;
      ms = lastMs;
      seq = 0;
    }
    counter = seq;
  }
  bytes[6] = (counter >> 8) & 0x0f;
  bytes[7] = counter & 0xff;
  nowMs = ms;
  // 48-bit timestamp
  const ts = BigInt(nowMs);
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  // version 7
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  // variant 10
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex: string[] = [];
  for (let i = 0; i < 16; i++) hex.push(bytes[i]!.toString(16).padStart(2, '0'));
  return (
    hex.slice(0, 4).join('') +
    '-' +
    hex.slice(4, 6).join('') +
    '-' +
    hex.slice(6, 8).join('') +
    '-' +
    hex.slice(8, 10).join('') +
    '-' +
    hex.slice(10, 16).join('')
  );
}

let deviceId: string | null = null;
/** Set the install's id at start (the app keeps it in the database's meta table). */
export function setDeviceId(id: string): void {
  deviceId = id;
}

/** A stable-ish per-install identifier used in the sync envelope. */
export function getDeviceId(): string {
  if (deviceId) return deviceId;
  try {
    const key = 'fairshare.deviceId';
    const existing = globalThis.localStorage?.getItem(key);
    if (existing) {
      deviceId = existing;
    } else {
      deviceId = uuidv7();
      globalThis.localStorage?.setItem(key, deviceId);
    }
  } catch {
    deviceId = uuidv7();
  }
  return deviceId;
}
