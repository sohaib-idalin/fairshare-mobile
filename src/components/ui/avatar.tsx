import { Text as RNText, View } from 'react-native';
import { avatarColor, initials } from '@/shared/lib/avatar';
import { cn } from '@/lib/cn';

/** "H S% L%" (the web palette) or a CSS colour, with an alpha. */
function tint(hsl: string, alpha = 1): string {
  if (hsl.startsWith('#') || hsl.startsWith('hsl') || hsl.startsWith('rgb')) return hsl;
  const [h, s, l] = hsl.split(' ');
  return `hsla(${h}, ${s}, ${l}, ${alpha})`;
}

/**
 * Round avatar, as on the web app: a soft tint of the person's colour with the
 * initials in the full colour, or an emoji for a group.
 */
export function Avatar({
  name,
  color,
  emoji,
  size = 40,
  className,
}: {
  name: string;
  color?: string | undefined;
  emoji?: string | undefined;
  size?: number;
  className?: string;
}) {
  const hsl = avatarColor(name, color);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn('items-center justify-center rounded-full', className)}
      style={{
        width: size,
        height: size,
        backgroundColor: tint(hsl, emoji ? 0.18 : 0.22),
        borderWidth: 1.5,
        borderColor: tint(hsl, 0.35),
      }}
    >
      {emoji ? (
        <RNText style={{ fontSize: size * 0.5, lineHeight: size * 0.62 }}>{emoji}</RNText>
      ) : (
        <RNText style={{ fontFamily: 'Inter_600SemiBold', fontSize: size * 0.38, lineHeight: size * 0.48, color: tint(hsl) }}>{initials(name)}</RNText>
      )}
    </View>
  );
}
