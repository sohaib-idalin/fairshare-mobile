/** Deterministic avatar color + initials from a name. Stable across sessions. */
const PALETTE = [
  '245 70% 60%', // indigo
  '210 70% 52%', // blue
  '265 60% 58%', // violet
  '330 65% 56%', // pink
  '18 80% 55%', // orange
  '152 55% 42%', // green
  '42 85% 50%', // amber
  '350 70% 55%', // red
  '190 65% 45%', // cyan
  '285 55% 55%', // purple
];

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function avatarColor(name: string, override?: string): string {
  if (override) return override;
  const idx = hash(name.trim().toLowerCase()) % PALETTE.length;
  return PALETTE[idx]!;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  // "You" would read "YO", the same as a Youssef or a Yousra beside it.
  if (parts.length === 1 && parts[0]!.toLowerCase() === 'you') return 'ME';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
