import { View } from 'react-native';
import { Text } from './Text';
import { avatarColor, initials } from '@/shared/lib/avatar';
import { font } from '@/theme/tokens';

/** Round initials avatar; the colour follows the name, like the web app. */
export function Avatar({ name, color, size = 44 }: { name: string; color?: string | undefined; size?: number }) {
  const hsl = avatarColor(name, color);
  // The palette is "H S% L%" triplets (web CSS); React Native wants hsl(H, S%, L%).
  const bg = hsl.startsWith('#') || hsl.startsWith('hsl') ? hsl : `hsl(${hsl.split(' ').join(', ')})`;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: '#fff', fontFamily: font.semibold, fontSize: size * 0.38, lineHeight: size * 0.46 }}>{initials(name)}</Text>
    </View>
  );
}
