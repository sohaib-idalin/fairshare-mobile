import { CloudError } from '@/cloud/client';

/** A cloud error in words for a toast. */
export function errorText(e: unknown): string {
  if (e instanceof CloudError && e.code === 'FS_BALANCE') return "Settle up first: your balance in this group isn't zero.";
  if (e instanceof CloudError && e.code === 'NETWORK') return "You're offline. Try again once you're connected.";
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.';
}
