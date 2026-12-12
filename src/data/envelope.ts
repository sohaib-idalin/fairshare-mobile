import type { Envelope } from '@/domain/types';
import { getDeviceId } from '@/domain/ids';

let displayNameProvider = (): string => 'You';
export function setDisplayNameProvider(fn: () => string): void {
  displayNameProvider = fn;
}

/** HLC-lite clock: monotonic even under backwards wall-clock skew. */
let lastTs = 0;
function nextTs(): number {
  const now = Date.now();
  lastTs = Math.max(now, lastTs + 1);
  return lastTs;
}

export function newEnvelope(): Envelope {
  const ts = nextTs();
  return {
    createdAt: new Date(ts).toISOString(),
    updatedAt: ts,
    serverUpdatedAt: null,
    deletedAt: null,
    rev: 1,
    lastEditedBy: { deviceId: getDeviceId(), displayName: displayNameProvider() },
    tier: 'local',
  };
}

/** Bump the envelope for an edit (increments rev + HLC timestamp). */
export function touchEnvelope<T extends Envelope>(entity: T): T {
  return {
    ...entity,
    updatedAt: nextTs(),
    rev: entity.rev + 1,
    lastEditedBy: { deviceId: getDeviceId(), displayName: displayNameProvider() },
  };
}
