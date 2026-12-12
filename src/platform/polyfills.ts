/**
 * Runs before anything else. Gives React Native the two browser globals the
 * shared code expects: crypto.getRandomValues (ids) and localStorage (device
 * id, small preferences). Both are already there on web.
 */
import { getRandomValues } from 'expo-crypto';
import 'expo-sqlite/localStorage/install';
import 'react-native-url-polyfill/auto';

const g = globalThis as { crypto?: { getRandomValues?: unknown } };
if (!g.crypto) g.crypto = {};
if (!g.crypto.getRandomValues) g.crypto.getRandomValues = getRandomValues;

// Amounts are formatted for navigator.language (shared money code). React
// Native has no navigator.language, so take the device locale from Intl.
const nav = (globalThis as { navigator?: { language?: string } }).navigator;
if (nav && !nav.language) {
  try {
    Object.defineProperty(nav, 'language', { value: Intl.DateTimeFormat().resolvedOptions().locale, configurable: true });
  } catch {
    /* formatting falls back to en-US */
  }
}
