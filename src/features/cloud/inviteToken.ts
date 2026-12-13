/**
 * The token in an invite link someone pasted: a full link
 * (https://…/join/abc or fairshare://join/abc) or the bare token.
 */
export function inviteToken(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  const m = /\/join\/([A-Za-z0-9_-]{6,128})(?:[/?#]|$)/.exec(t);
  if (m) return m[1]!;
  return /^[A-Za-z0-9_-]{6,128}$/.test(t) ? t : null;
}
