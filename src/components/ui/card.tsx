import { View, type ViewProps } from 'react-native';
import { cn } from '@/lib/cn';

/**
 * A tonal surface, as on the web app: the tone does the separating, the faint
 * hairline only keeps white-on-near-white crisp in the light theme.
 */
export function Card({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('rounded-lg border border-border/60 bg-surface', className)} {...props} />;
}
