/**
 * Cloud configuration, set at build time (EXPO_PUBLIC_* in .env). Without the
 * first two the app is the Local tier only and never loads the Supabase client.
 * These are the same project and public (anon) key as the web app.
 */
export const cloudConfig = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  publicOrigin: process.env.EXPO_PUBLIC_PUBLIC_ORIGIN ?? '',
};

export function isCloudConfigured(): boolean {
  return /^https:\/\/.+/.test(cloudConfig.url) && cloudConfig.anonKey.length > 20;
}

/** Origin for links people send to each other (invites, public views). */
export function publicOrigin(): string {
  if (cloudConfig.publicOrigin) return cloudConfig.publicOrigin;
  const loc = (globalThis as { location?: { origin?: string } }).location;
  return loc?.origin && /^https?:/.test(loc.origin) ? loc.origin : '';
}
