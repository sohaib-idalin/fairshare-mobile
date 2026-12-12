import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/theme';

const CARD = 'rounded-lg border border-border/60 bg-surface';

/** A tonal surface, the same as the web app's `.card`. */
export function Card({ children, style, onPress, accessibilityLabel, className }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string; className?: string }) {
  const { scheme } = useTheme();
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        android_ripple={{ color: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,20,40,0.06)', foreground: true }}
        className={cn(CARD, 'overflow-hidden p-4 active:bg-muted/60', className)}
        style={style}
        {...(accessibilityLabel ? { accessibilityLabel } : {})}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View className={cn(CARD, 'p-4', className)} style={style}>
      {children}
    </View>
  );
}
