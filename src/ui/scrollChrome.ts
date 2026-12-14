import { makeMutable, withTiming } from "react-native-reanimated";
import { EASE_EMPHASIZED } from "./motion";

/**
 * How far the Add button has shrunk to its round icon: 0 shows "Add", 1 is
 * the plain circle. Pages set it as they scroll, so it reads like the web
 * app's extended button: down shrinks it, up or the top of the page brings
 * the label back.
 */
export const addShrink = makeMutable(0);

export const SHRINK_MS = 200;
/** Scroll this far in one direction before the button changes. */
export const SHRINK_STEP = 12;
/** Near the top, the label always shows. */
export const SHRINK_TOP = 24;

export function setAddShrink(to: 0 | 1, reduced: boolean) {
  "worklet";
  if (addShrink.value === to) return;
  addShrink.value = reduced
    ? to
    : withTiming(to, { duration: SHRINK_MS, easing: EASE_EMPHASIZED });
}
