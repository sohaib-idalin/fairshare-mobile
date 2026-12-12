import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useSettings } from '@/state/settings';

/** Small taps of feedback. Silent on web and when turned off in Settings. */
function on(): boolean {
  return Platform.OS !== 'web' && useSettings.getState().haptics;
}
export const haptic = {
  tap: () => on() && void Haptics.selectionAsync(),
  light: () => on() && void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => on() && void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  success: () => on() && void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warn: () => on() && void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};
