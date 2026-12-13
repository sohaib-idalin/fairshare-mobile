import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTheme } from '@/ui/theme/ThemeProvider';
import { Text } from '@/ui/Text';

/**
 * Google sends people back to fairshare://auth/callback. The sign-in itself
 * finishes in the browser tab's handler; if Android also opens this address
 * in the app, step back to where the person was.
 */
export default function AuthCallback() {
  const { c } = useTheme();
  useEffect(() => {
    const t = setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/account' as Href);
    }, 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-bg">
      <ActivityIndicator color={c('primary')} />
      <Text tone="muted">Signing you in…</Text>
    </View>
  );
}
