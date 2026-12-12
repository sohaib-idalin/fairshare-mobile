import { View } from 'react-native';
import { Text } from './Text';
import { avatarColor, hsla, initials } from './avatarColor';

interface AvatarProps {
  name: string;
  color?: string | undefined;
  emoji?: string | undefined;
  size?: number;
}

/** Initials (or a group's emoji) on a tint of the person's colour. */
export function Avatar({ name, color, emoji, size = 40 }: AvatarProps) {
  const hsl = avatarColor(name, color);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: hsla(hsl, emoji ? 0.18 : 0.22),
        borderWidth: 1.5,
        borderColor: hsla(hsl, 0.35),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        weight="semibold"
        allowFontScaling={false}
        style={{ color: hsla(hsl), fontSize: emoji ? size * 0.5 : size * 0.38, lineHeight: emoji ? size * 0.62 : size * 0.5 }}
      >
        {emoji ?? initials(name)}
      </Text>
    </View>
  );
}

/** Overlapping avatars for a group's members. */
export function AvatarStack({ names, max = 4, size = 26 }: { names: string[]; max?: number; size?: number }) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  return (
    <View className="flex-row items-center">
      {shown.map((n, i) => (
        <View key={i} className="rounded-full border-2 border-surface" style={{ marginLeft: i === 0 ? 0 : -size * 0.35 }}>
          <Avatar name={n} size={size} />
        </View>
      ))}
      {extra > 0 && (
        <View
          className="items-center justify-center rounded-full border-2 border-surface bg-muted"
          style={{ width: size + 4, height: size + 4, marginLeft: -size * 0.35 }}
        >
          <Text variant="caption" weight="semibold" tone="muted" allowFontScaling={false}>
            +{extra}
          </Text>
        </View>
      )}
    </View>
  );
}
