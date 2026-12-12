import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { takeReturnPath, useAuth } from '@/cloud/auth';
import { useTheme } from '@/theme/theme';
import { Text } from '@/ui/Text';

/**
 * Google sends people back here. On the web, Supabase reads the code from the
 * address and signs in; on the phone the sign-in already finished in the
 * browser tab. Either way, go home once the account is known.
 */
export default function AuthCallback() {
  const { c } = useTheme();
  const status = useAuth((s) => s.status);
  useEffect(() => {
    if (status === 'signedIn' || status === 'signedOut' || status === 'unconfigured') router.replace((takeReturnPath() ?? '/') as '/');
  }, [status]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: c.bg }}>
      <ActivityIndicator color={c.primary} />
      <Text tone="muted">Signing you in…</Text>
    </View>
  );
}
