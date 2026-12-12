/**
 * Retry timing for sync: exponential backoff with full jitter, capped.
 * attempt 1 → up to 2 s, 2 → 4 s, … capped at 5 minutes.
 */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(300_000, 1000 * 2 ** Math.max(1, attempt));
  return Math.round(500 + random() * (ceiling - 500));
}

/**
 * Postgres error classes worth retrying: connection trouble, serialization
 * failures and deadlocks, and resource limits. Everything else (a rule or a
 * check said no) will fail the same way again, so it waits for the person.
 */
export function isTransientError(code: string | undefined): boolean {
  if (!code) return true;
  return /^(08|40|53|57P|58)/.test(code) || code === 'NETWORK' || code === 'TIMEOUT';
}

/** Human wording for a failed push, from the server's FS_* error prefix. */
export function describeSyncError(error: string): string {
  const m = /^FS_([A-Z_]+):\s*(.*)$/.exec(error);
  if (m) return m[2] || error;
  if (/row-level security|permission denied/i.test(error)) return 'You no longer have permission to change this.';
  if (/violates check constraint|not-null/i.test(error)) return 'The server could not accept this value.';
  return error;
}
