/**
 * Cloud configuration. Everything cloud is optional: without these variables
 * the app is the Local tier only and never loads the Supabase client.
 */
export const cloudConfig = {
  // Expo inlines EXPO_PUBLIC_* at build time; the anon key is public by design.
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  vapidPublicKey: '',
  publicOrigin: process.env.EXPO_PUBLIC_PUBLIC_ORIGIN ?? 'https://fair-share-lac.vercel.app',
};

export function isCloudConfigured(): boolean {
  return /^https:\/\/.+/.test(cloudConfig.url) && cloudConfig.anonKey.length > 20;
}

export function isPushConfigured(): boolean {
  return isCloudConfigured() && cloudConfig.vapidPublicKey.length > 40;
}

/** Origin for links people send to each other (invites, public views). */
export function publicOrigin(): string {
  return cloudConfig.publicOrigin;
}
