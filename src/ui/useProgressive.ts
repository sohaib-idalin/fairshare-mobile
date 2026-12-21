import { useEffect, useState } from 'react';

/**
 * How many rows of a long list to draw: the first screenful at once, the rest
 * two frames later. The page then appears as soon as its top is ready instead
 * of waiting for every row, which made the first opening of a page feel heavy.
 */
export function useProgressive(full: number, first = 14): number {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return ready ? full : Math.min(first, full);
}
