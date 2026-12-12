/** Deterministic avatar colour and initials from a name, as on the web app. */
const PALETTE = [
  '245 70% 60%',
  '210 70% 52%',
  '265 60% 58%',
  '330 65% 56%',
  '18 80% 55%',
  '152 55% 42%',
  '42 85% 50%',
  '350 70% 55%',
  '190 65% 45%',
  '285 55% 55%',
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
  return PALETTE[hash(name.trim().toLowerCase()) % PALETTE.length]!;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

/** "245 70% 60%" with an alpha, as an hsla() string React Native understands. */
export function hsla(hsl: string, alpha = 1): string {
  const [h, s, l] = hsl.split(' ');
  return `hsla(${h}, ${s}, ${l}, ${alpha})`;
}
