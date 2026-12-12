import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Sheet } from './Sheet';
import { Text } from './Text';

export interface SheetAction {
  label: string;
  hint?: string | undefined;
  icon?: (color: string) => ReactNode;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** A sheet with a short list of things to do. Picking one closes it first. */
export function ActionSheet({ visible, onClose, title, actions, children }: { visible: boolean; onClose: () => void; title: string; actions: SheetAction[]; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {children}
      <View style={{ gap: 2 }}>
        {actions.map((a) => {
          const color = a.danger ? c.debt : c.fg;
          return (
            <PressableScale
              key={a.label}
              disabled={!!a.disabled}
              accessibilityState={{ disabled: !!a.disabled }}
              onPress={() => {
                onClose();
                // Let the sheet start closing before the next one opens.
                setTimeout(a.onPress, 180);
              }}
              scaleTo={0.985}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.sm, borderRadius: radius.md, opacity: a.disabled ? 0.45 : 1 }}
            >
              {a.icon ? (
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: a.danger ? c.debtSoft : c.muted, alignItems: 'center', justifyContent: 'center' }}>{a.icon(color)}</View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" style={{ color }}>
                  {a.label}
                </Text>
                {a.hint ? (
                  <Text variant="caption" tone="muted">
                    {a.hint}
                  </Text>
                ) : null}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </Sheet>
  );
}
