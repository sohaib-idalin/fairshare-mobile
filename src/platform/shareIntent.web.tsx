import type { ReactNode } from "react";

/** A web page can't receive photos from another app's share sheet. */
export function ShareIntentProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
