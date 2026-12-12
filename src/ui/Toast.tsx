import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

interface ToastState {
  id: number;
  message: string | null;
  action?: { label: string; run: () => void } | undefined;
  show: (message: string, action?: { label: string; run: () => void }) => void;
  hide: () => void;
}

export const useToast = create<ToastState>((set, get) => ({
  id: 0,
  message: null,
  show: (message, action) => set({ id: get().id + 1, message, action }),
  hide: () => set({ message: null, action: undefined }),
}));

/** Show a short message at the bottom, with an optional action like Undo. */
export const toast = (message: string, action?: { label: string; run: () => void }) => useToast.getState().show(message, action);

export function ToastHost() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { id, message, action, hide } = useToast();
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(hide, action ? 5000 : 2800);
    return () => clearTimeout(t);
  }, [id, message, action, hide]);
  if (!message) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingBottom: insets.bottom + 84 }]}>
      <Animated.View
        key={id}
        entering={FadeInDown.springify().damping(16)}
        exiting={FadeOutDown.duration(160)}
        accessibilityLiveRegion="polite"
        style={[styles.toast, { backgroundColor: c.fg, shadowColor: c.shadow }]}
      >
        <Text variant="label" style={{ color: c.bg, flex: 1 }}>
          {message}
        </Text>
        {action ? (
          <PressableScale
            onPress={() => {
              action.run();
              hide();
            }}
            style={{ paddingHorizontal: space.sm, paddingVertical: 6 }}
          >
            <Text variant="label" style={{ color: c.primarySoft }}>
              {action.label}
            </Text>
          </PressableScale>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    alignSelf: 'center',
    maxWidth: 520,
    marginHorizontal: space.lg,
    paddingVertical: 12,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
