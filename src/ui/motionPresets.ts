import { FadeInDown, ReduceMotion } from "react-native-reanimated";

/**
 * Toasts and other small arrivals: a short, slightly springy rise. Kept
 * firm (high damping) so it settles without a wobble.
 */
export const toastIn = FadeInDown.springify().damping(22).stiffness(260).reduceMotion(ReduceMotion.System);
