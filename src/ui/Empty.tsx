import { motion } from '@/ui/motion';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Text } from './Text';

/** A friendly empty state: icon in a soft circle, a line, and an action. */
export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  const { c, reduceMotion } = useTheme();
  return (
    <Animated.View entering={motion(FadeInDown.springify().damping(18), reduceMotion)} style={{ alignItems: 'center', paddingVertical: space.xl, gap: space.sm }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm }}>
        {icon}
      </View>
      <Text variant="heading" center>
        {title}
      </Text>
      {body ? (
        <Text tone="muted" center style={{ maxWidth: 300 }}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: space.md }}>{action}</View> : null}
    </Animated.View>
  );
}
