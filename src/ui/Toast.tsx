import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { Text } from './Text';

type ToastItem = { id: number; message: string; undo?: (() => void) | undefined };
type ShowToast = (message: string, opts?: { undo?: () => void }) => void;

const ToastContext = createContext<ShowToast>(() => {});

/** Short messages at the bottom, above the tab bar, with an Undo when the step can be undone. */
export function ToastProvider({ children, bottomOffset = 96 }: { children: ReactNode; bottomOffset?: number }) {
  const [item, setItem] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const show = useCallback<ShowToast>((message, opts) => {
    if (timer.current) clearTimeout(timer.current);
    const id = Date.now();
    setItem({ id, message, undo: opts?.undo });
    timer.current = setTimeout(() => setItem((t) => (t?.id === id ? null : t)), opts?.undo ? 6000 : 3500);
  }, []);
  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);
  // Each new toast rises the last few pixels into place with a firm spring,
  // so it reads as arriving rather than blinking on.
  const reduced = useReducedMotion();
  const t = useSharedValue(1);
  const id = item?.id;
  useEffect(() => {
    if (id === undefined || reduced) return;
    t.set(0);
    t.set(withSpring(1, { damping: 22, stiffness: 260 }));
  }, [id, reduced, t]);
  const rise = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 1.4),
    transform: [{ translateY: (1 - t.value) * 16 }],
  }));
  return (
    <ToastContext.Provider value={show}>
      {children}
      {item ? (
        <View pointerEvents="box-none" className="absolute left-0 right-0 px-4" style={{ bottom: insets.bottom + bottomOffset }}>
          {/* Rises in from below and fades away, so it reads as arriving, not blinking on. */}
          <Animated.View style={rise}>
          <View className="min-h-12 flex-row items-center gap-3 rounded-md bg-fg px-4 py-3" accessibilityLiveRegion="polite">
            <Text variant="body" className="flex-1 text-bg">
              {item.message}
            </Text>
            {item.undo ? (
              <Pressable
                onPress={() => {
                  item.undo?.();
                  setItem(null);
                }}
                hitSlop={12}
                accessibilityRole="button"
              >
                <Text variant="label" weight="bold" className="text-primary-soft">
                  Undo
                </Text>
              </Pressable>
            ) : null}
          </View>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  return useContext(ToastContext);
}
