import { Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { useIsFocused } from 'expo-router';

// A promise that never settles: throwing it holds a subtree as it is.
const never = new Promise<never>(() => {});

function Hold({ hold, children }: { hold: boolean; children: ReactNode }): ReactNode {
  if (hold) throw never;
  return children;
}

/**
 * Keeps a hidden tab exactly as it was instead of drawing it again on every
 * change made elsewhere (the same idea as react-freeze). It's drawn once while
 * hidden, so it's ready the first time it's opened, then held until it's
 * shown again, when it catches up with one render.
 */
export function heldWhenHidden<P extends object>(Screen: ComponentType<P>): ComponentType<P> {
  function Held(props: P) {
    const focused = useIsFocused();
    const [drawn, setDrawn] = useState(false);
    useEffect(() => {
      const frame = requestAnimationFrame(() => setDrawn(true));
      return () => cancelAnimationFrame(frame);
    }, []);
    return (
      <Suspense fallback={null}>
        <Hold hold={drawn && !focused}>
          <Screen {...props} />
        </Hold>
      </Suspense>
    );
  }
  Held.displayName = `Held(${Screen.displayName ?? Screen.name})`;
  return Held;
}
