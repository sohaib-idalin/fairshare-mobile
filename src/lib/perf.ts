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
const at = () => Math.round(performance.now());
let renders = 0;

/** Counts a render of a common building block (text, icon, button, row). */
export function countRender(): void {
  renders++;
}

/** A moment worth placing on the timeline: `FSPERF event <what> at=<ms>`. */
export function perfEvent(what: string): void {
  console.log(`FSPERF event ${what} at=${at()} renders=${renders}`);
}

/**
 * For the first seconds after starting, notes every time the app's JavaScript
 * was busy for more than 50 ms in one go (`FSPERF busy at=<ms> for=<ms>`):
 * a press in that moment waits for it.
 */
export function watchBusy(forMs = 8000): void {
  const start = performance.now();
  let last = start;
  let seenRenders = 0;
  const tick = () => {
    const t = performance.now();
    if (t - last > 50) console.log(`FSPERF busy at=${Math.round(last)} for=${Math.round(t - last)} renders=${renders - seenRenders}`);
    seenRenders = renders;
    last = t;
    if (t - start < forMs) setTimeout(tick, 4);
  };
  setTimeout(tick, 4);
}

/** Called on every press, so the next screen can measure from it. */
export function notePress(what?: string): void {
  pressedAt = performance.now();
  if (what) perfEvent(`press ${what}`);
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
        else console.log(`FSPERF ${name} ${visit} ms=${ms} worst=${Math.round(worst)} slow=${slow} at=${Math.round(from)}`);
      };
      requestAnimationFrame(tick);
    });
  });
}
