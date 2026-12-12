/** "Good morning, Sam": a greeting that follows the clock. */
export function greeting(name: string, now: Date = new Date()): string {
  const h = now.getHours();
  const part = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const trimmed = name.trim();
  return trimmed ? `${part}, ${trimmed}` : part;
}

/** "Friday, 11 December" in the device's locale. */
export function todayLabel(now: Date = new Date(), locale?: string): string {
  return now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
}
