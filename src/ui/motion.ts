import { Easing } from "react-native-reanimated";

/** The web app's easing curves, so motion feels the same on the phone. */
export const EASE_SWIFT = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_EMPHASIZED = Easing.bezier(0.2, 0, 0, 1);

/** The web app's page-in: 300 ms, rising 10 px with a hint of scale. */
export const PAGE_IN_MS = 300;
