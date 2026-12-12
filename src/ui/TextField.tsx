import { forwardRef, useState, type ComponentRef } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { Text } from './Text';
import { cn } from './cn';
import { useTheme } from './theme/ThemeProvider';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | undefined;
  className?: string;
  /** Set inside a bottom sheet, so the sheet moves above the keyboard. */
  inSheet?: boolean;
}

/** A labelled text box in the web app's tinted style; the outline turns primary on focus. */
export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(function TextField({ label, hint, error, className, inSheet, onFocus, onBlur, ...props }, ref) {
  const Input = (inSheet ? BottomSheetTextInput : TextInput) as typeof TextInput;
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View className={className ?? ''}>
      {label ? (
        <Text variant="label" tone="muted" className="mb-1.5">
          {label}
        </Text>
      ) : null}
      <Input
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={c('muted-fg', 0.8)}
        selectionColor={c('primary')}
        cursorColor={c('primary')}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={cn(
          'min-h-12 rounded-md border bg-input px-3.5 text-body text-fg font-normal',
          error ? 'border-debt' : focused ? 'border-primary' : 'border-border',
        )}
        {...props}
      />
      {error ? (
        <Text variant="caption" tone="debt" className="mt-1">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted" className="mt-1">
          {hint}
        </Text>
      ) : null}
    </View>
  );
});
