import { useState, type ReactNode } from 'react';
import { Modal, Pressable as RNPressable, View } from 'react-native';
import { Button } from './Button';
import { Text } from './Text';
import { TextField } from './TextField';

/**
 * A confirm dialog for steps that remove or change something. With
 * `typeToConfirm`, the confirm button stays off until that word is typed,
 * for the few steps that wipe everything.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  typeToConfirm,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body?: string | undefined;
  confirmLabel: string;
  danger?: boolean;
  typeToConfirm?: string | undefined;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setTyped('');
  }
  const locked = typeToConfirm != null && typed.trim().toUpperCase() !== typeToConfirm.toUpperCase();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <RNPressable className="flex-1 items-center justify-center bg-scrim/50 px-8" onPress={onCancel} accessibilityLabel="Close">
        <RNPressable className="w-full rounded-xl bg-elevated p-6" onPress={() => {}}>
          <Text variant="title-lg" accessibilityRole="header">
            {title}
          </Text>
          {body ? (
            <Text variant="body" tone="muted" className="mt-2">
              {body}
            </Text>
          ) : null}
          {children ? <View className="mt-3">{children}</View> : null}
          {typeToConfirm ? (
            <TextField
              className="mt-4"
              label={`Type ${typeToConfirm} to confirm`}
              value={typed}
              onChangeText={setTyped}
              autoCapitalize="characters"
              autoCorrect={false}
              testID="confirm-type"
            />
          ) : null}
          <View className="mt-6 flex-row justify-end gap-2">
            <Button label="Cancel" variant="ghost" onPress={onCancel} />
            <Button
              label={confirmLabel}
              variant={danger ? 'danger' : 'primary'}
              disabled={locked}
              onPress={onConfirm}
              testID="confirm-ok"
            />
          </View>
        </RNPressable>
      </RNPressable>
    </Modal>
  );
}
