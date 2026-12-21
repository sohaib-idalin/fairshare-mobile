/**
 * Screen timings, printed to the phone's log as `FSPERF <screen> <first|again>
 * ms=<n>`: the time from the press that opened a screen to its first frame on
 * screen. The emulator run reads these lines back to compare builds. Nothing is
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
      console.log(`FSPERF ${name} ${visit} ms=${Math.round(performance.now() - from)}`);
    });
  });
}
