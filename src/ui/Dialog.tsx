import { Modal, Pressable as RNPressable, View } from 'react-native';
import { Button } from './Button';
import { Text } from './Text';

/** A confirm dialog for steps that remove or change something. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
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
          <View className="mt-6 flex-row justify-end gap-2">
            <Button label="Cancel" variant="ghost" onPress={onCancel} />
            <Button label={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={onConfirm} />
          </View>
        </RNPressable>
      </RNPressable>
    </Modal>
  );
}
