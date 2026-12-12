import { existsSync } from 'node:fs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json plus one build-time switch: Firebase (push notifications) is wired in
 * only when google-services.json is present. The Android workflow writes it from
 * the GOOGLE_SERVICES_JSON secret; it is never committed.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile = existsSync('./google-services.json') ? './google-services.json' : undefined;
  return {
    ...(config as ExpoConfig),
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
  };
};
