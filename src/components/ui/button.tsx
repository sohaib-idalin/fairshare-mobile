import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, type PressableProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';
import { useTheme } from '@/theme/theme';
import { TextClassContext } from './text';

/*
 * The web app's emphasis ladder: primary (filled) for the one action you are
 * meant to take next, tonal for strong secondary ones, secondary and outline
 * for the rest, ghost for toolbar actions. Full pills.
 */
export const buttonVariants = cva('flex-row items-center justify-center rounded-full', {
  variants: {
    variant: {
      primary: 'bg-primary',
      tonal: 'bg-primary-soft',
      secondary: 'bg-muted',
      outline: 'border border-border',
      ghost: '',
      danger: 'bg-debt',
    },
    size: {
      sm: 'h-9 gap-1.5 px-3.5',
      md: 'h-11 gap-2 px-5',
      lg: 'h-12 gap-2 px-6',
      icon: 'h-11 w-11',
    },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
});

const textVariants = cva('font-semibold', {
  variants: {
    variant: {
      primary: 'text-primary-fg',
      tonal: 'text-primary',
      secondary: 'text-fg',
      outline: 'text-fg',
      ghost: 'text-fg',
      danger: 'text-white',
    },
    size: { sm: 'text-sm', md: 'text-sm', lg: 'text-[15px]', icon: 'text-sm' },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
});

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;

export interface ButtonProps extends Omit<PressableProps, 'children'>, VariantProps<typeof buttonVariants> {
  className?: string;
  loading?: boolean;
  children: ReactNode;
}

export function Button({ variant, size, className, loading, disabled, children, ...props }: ButtonProps) {
  const { c, scheme } = useTheme();
  const off = !!(disabled || loading);
  const onFill = variant === 'primary' || variant === 'danger' || variant == null;
  return (
    <TextClassContext.Provider value={textVariants({ variant, size })}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: off, busy: !!loading }}
        disabled={off}
        android_ripple={{ color: onFill ? 'rgba(255,255,255,0.18)' : scheme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(15,20,40,0.08)', foreground: true }}
        className={cn(buttonVariants({ variant, size }), 'overflow-hidden', off && 'opacity-50', 'web:active:opacity-80', className)}
        {...props}
      >
        {loading ? <ActivityIndicator size="small" color={onFill ? c.primaryFg : c.primary} /> : children}
      </Pressable>
    </TextClassContext.Provider>
  );
}
