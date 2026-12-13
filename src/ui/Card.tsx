import { View, type ViewProps } from 'react-native';
import { cn } from './cn';

/** A surface with the web app's soft border. Depth comes from tone, not shadows. */
export function Card({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('rounded-lg border border-border/60 bg-surface', className)} {...props} />;
}

/** One surface holding rows split by hairlines (the web app's list-group). */
export function ListGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View className={cn('overflow-hidden rounded-lg border border-border/60 bg-surface', className)}>
      {items.map((child, i) => (
        <View key={i} className={i > 0 ? 'border-t border-border/60' : 'border-t-0'}>
          {child}
        </View>
      ))}
    </View>
  );
}
