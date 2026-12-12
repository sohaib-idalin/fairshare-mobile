import { View } from 'react-native';
import { AlertTriangle, Info } from 'lucide-react-native';
import { Text } from './Text';
import { Icon } from './Icon';
import { cn } from './cn';

/** A short notice inside a form or screen. */
export function Banner({ message, tone = 'warn' }: { message: string; tone?: 'warn' | 'info' }) {
  return (
    <View className={cn('flex-row items-start gap-2.5 rounded-md px-3.5 py-3', tone === 'warn' ? 'bg-warn/12' : 'bg-primary-soft/50')} accessibilityLiveRegion="polite">
      <Icon icon={tone === 'warn' ? AlertTriangle : Info} size={18} tone={tone === 'warn' ? 'warn' : 'primary'} />
      <Text variant="label" weight="normal" className="flex-1">
        {message}
      </Text>
    </View>
  );
}
