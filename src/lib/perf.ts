/**
 * Screen timings, printed to the phone's log as
 * `FSPERF <screen> <first|again> ms=<n> worst=<n> slow=<n>`:
 * - ms: the time from the press that opened a screen to its first frame;
 * - worst: the longest gap between two frames in the half second after that,
 *   while the page fades in (a smooth fade keeps it near 16 ms);
 * - slow: how many of those frames came later than 50 ms.
 * The emulator run reads these lines back to compare builds. Nothing is
 * stored or sent anywhere.
 */
let pressedAt = 0;
const seen = new Set<string>();

/** Called on every press, so the next screen can measure from it. */
export function notePress(): void {
  pressedAt = performance.now();
}

/** Called when a screen comes into view: logs once its frame is drawn. */
export function noteScreenShown(name: string, renderStartedAt?: number): void {
  const now = performance.now();
  const from = pressedAt && now - pressedAt < 3000 ? pressedAt : (renderStartedAt ?? now);
  pressedAt = 0;
  const visit = seen.has(name) ? 'again' : 'first';
  seen.add(name);
  requestAnimationFrame(() => {
    // Two frames: the first one runs before the native side has drawn.
    requestAnimationFrame(() => {
      const shown = performance.now();
      const ms = Math.round(shown - from);
      let last = shown;
      let worst = 0;
      let slow = 0;
      const tick = () => {
        const t = performance.now();
        const gap = t - last;
        last = t;
        if (gap > worst) worst = gap;
        if (gap > 50) slow++;
        if (t - shown < 500) requestAnimationFrame(tick);
        else console.log(`FSPERF ${name} ${visit} ms=${ms} worst=${Math.round(worst)} slow=${slow}`);
      };
      requestAnimationFrame(tick);
    });
  });
}
