import { Platform } from 'react-native';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
} from '@expo-google-fonts/instrument-sans';
import {
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';

/**
 * The app's two typefaces. On Android they're built into the app (expo-font in
 * app.json), so the first screen doesn't wait for them to load; only the web
 * build loads them at start.
 */
export const WEB_FONTS =
  Platform.OS === 'web'
    ? {
        InstrumentSans_400Regular,
        InstrumentSans_500Medium,
        InstrumentSans_600SemiBold,
        InstrumentSans_700Bold,
        BricolageGrotesque_500Medium,
        BricolageGrotesque_600SemiBold,
        BricolageGrotesque_700Bold,
        BricolageGrotesque_800ExtraBold,
      }
    : {};
