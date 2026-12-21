import { View } from 'react-native';
import { Text } from './Text';
import { avatarColor, hsla, initials } from './avatarColor';

interface AvatarProps {
  name: string;
  color?: string | undefined;
  emoji?: string | undefined;
  size?: number;
}

/** Initials (or a group's emoji) on a tint of the person's colour, in a rounded square. */
export function Avatar({ name, color, emoji, size = 40 }: AvatarProps) {
  const hsl = avatarColor(name, color);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.34),
        backgroundColor: hsla(hsl, emoji ? 0.16 : 0.2),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        variant="title"
        weight="bold"
        allowFontScaling={false}
        style={{ color: hsla(hsl), fontSize: emoji ? size * 0.5 : size * 0.4, lineHeight: emoji ? size * 0.62 : size * 0.5, letterSpacing: 0 }}
      >
        {emoji ?? initials(name)}
      </Text>
    </View>
  );
}

/** Overlapping avatars for a group's members. */
export function AvatarStack({ names, max = 4, size = 26, onInk = false }: { names: string[]; max?: number; size?: number; onInk?: boolean }) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  return (
    <View className="flex-row items-center">
      {shown.map((n, i) => (
        <View key={i} className={onInk ? 'border-2 border-ink' : 'border-2 border-bg'} style={{ marginLeft: i === 0 ? 0 : -size * 0.3, borderRadius: Math.round((size + 4) * 0.36) }}>
          <Avatar name={n} size={size} />
        </View>
      ))}
      {extra > 0 && (
        <View
          className={onInk ? 'items-center justify-center border-2 border-ink bg-ink-fg/15' : 'items-center justify-center border-2 border-bg bg-muted'}
          style={{ width: size + 4, height: size + 4, marginLeft: -size * 0.3, borderRadius: Math.round((size + 4) * 0.36) }}
        >
          <Text variant="caption" weight="semibold" tone="muted" allowFontScaling={false}>
            +{extra}
          </Text>
        </View>
      )}
    </View>
  );
}
