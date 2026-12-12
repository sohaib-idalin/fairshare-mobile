import { Platform } from 'react-native';
import { useSettings } from '@/state/settings';

/** A plain name for this kind of device. */
export function defaultDeviceName(): string {
  if (Platform.OS === 'android') return 'Android phone';
  if (Platform.OS === 'ios') return 'iPhone or iPad';
  return 'Web browser';
}

/** The name set in Settings, or the default. */
export function deviceName(): string {
  const set = useSettings.getState().deviceName.trim();
  return set ? set.slice(0, 60) : defaultDeviceName();
}
