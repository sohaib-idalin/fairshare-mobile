import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui/Text';

/** A centred card on its own, for pages opened from a link (join, public view). */
export function StandalonePage({ title, footer, children }: { title?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.lg, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg }}>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: space.md }}>
        <Text variant="caption" tone="primary" center style={{ fontWeight: '700', letterSpacing: 0.5 }}>
          FairShare
        </Text>
        <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.md }}>
          {title ? (
            <Text variant="title" accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {children}
        </View>
        {footer ? (
          <Text variant="caption" tone="muted" center>
            {footer}
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}
