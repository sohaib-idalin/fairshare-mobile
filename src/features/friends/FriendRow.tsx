import type { ReactNode } from 'react';
import { Layers, Pin } from 'lucide-react-native';
import { CardRow } from '@/ui/CardRow';
import { Icon } from '@/ui/Icon';
import { Avatar } from '@/ui/Avatar';

/** One friend as a ledger line: avatar, name, a hint line and the balance. */
export function FriendRow({
  name,
  color,
  pinned,
  hasGroup,
  ...rest
}: {
  name: string;
  color?: string | undefined;
  pinned?: boolean | undefined;
  hasGroup?: boolean | undefined;
  subtitle?: string | undefined;
  trailing?: ReactNode;
  actions?: ReactNode;
  selecting?: boolean;
  selected?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
  testID?: string;
}) {
  return (
    <CardRow
      {...rest}
      title={name}
      leading={<Avatar name={name} color={color} />}
      titleIcons={{ before: pinned ? <Icon icon={Pin} size={13} tone="primary" /> : null, after: hasGroup ? <Icon icon={Layers} size={13} tone="muted-fg" /> : null }}
    />
  );
}
