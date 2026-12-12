import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';
import { Archive, ChevronDown, ChevronRight } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** A folded list of archived rows at the end of a list. */
export function ArchivedSection({ count, children }: { count: number; children: ReactNode }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  if (count === 0) return null;
  return (
    <View style={{ gap: space.sm, marginTop: space.sm }}>
      <PressableScale onPress={() => setOpen((v) => !v)} accessibilityState={{ expanded: open }} accessibilityLabel={`Archived, ${count}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 }}>
        <Archive size={16} color={c.mutedFg} />
        <Text variant="label" tone="muted" style={{ flex: 1 }}>
          Archived ({count})
        </Text>
        {open ? <ChevronDown size={18} color={c.mutedFg} /> : <ChevronRight size={18} color={c.mutedFg} />}
      </PressableScale>
      {open ? children : null}
    </View>
  );
}
