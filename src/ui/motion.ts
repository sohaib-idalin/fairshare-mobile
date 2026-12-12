import { ReduceMotion } from 'react-native-reanimated';

interface Reducible<T> {
  reduceMotion(r: ReduceMotion): T;
}

/** Entering/exiting animations that switch off with the user's reduce-motion setting (or the phone's). */
export function motion<T>(anim: Reducible<T>, reduce: boolean): T {
  return anim.reduceMotion(reduce ? ReduceMotion.Always : ReduceMotion.System);
}
