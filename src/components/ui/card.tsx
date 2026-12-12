import { View, type ViewProps } from 'react-native';
import { Surface } from 'react-native-paper';
import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/theme';

/** Paper variant: a Material You surface (tonal elevation 1, 16px corners). */
export function Card({ className, children, style, ...props }: ViewProps & { className?: string }) {
  const { c } = useTheme();
  return (
    <Surface elevation={1} mode="flat" style={[{ borderRadius: 16, backgroundColor: c.surface }, style]} {...(props as object)}>
      <View className={cn(className)}>{children}</View>
    </Surface>
  );
}
