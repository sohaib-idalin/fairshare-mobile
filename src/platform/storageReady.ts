/** On a phone the database opens at once, so there is nothing to wait for. */
export function prepareStorage(): Promise<void> | null {
  return null;
}
