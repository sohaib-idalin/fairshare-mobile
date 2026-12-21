import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { countRender } from "@/lib/perf";
import { cn } from './cn';

export type TextVariant = 'display' | 'headline' | 'title-lg' | 'title' | 'body' | 'label' | 'caption';
export type TextTone = 'fg' | 'muted' | 'primary' | 'debt' | 'credit' | 'warn' | 'on-primary';
type Weight = 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';

const variantClass: Record<TextVariant, string> = {
  display: 'text-display font-extrabold',
  headline: 'text-headline font-bold',
  'title-lg': 'text-title-lg font-bold',
  title: 'text-title font-semibold',
  body: 'text-body font-normal',
  label: 'text-label font-medium',
  caption: 'text-caption font-normal',
};

const toneClass: Record<TextTone, string> = {
  fg: 'text-fg',
  muted: 'text-muted-fg',
  primary: 'text-primary',
  debt: 'text-debt',
  credit: 'text-credit',
  warn: 'text-warn',
  'on-primary': 'text-primary-fg',
};

const weightClass: Record<Weight, string> = {
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  weight?: Weight;
  /** Figures of equal width, so amounts line up in columns. */
  tabular?: boolean;
  className?: string;
}

/** All text in the app goes through this, so every line uses Inter and a type role. */
export function Text({ variant = 'body', tone = 'fg', weight, tabular, className, style, ...props }: TextProps) {
  countRender();
  return (
    <RNText
      className={cn(variantClass[variant], toneClass[tone], weight && weightClass[weight], className)}
      style={[tabular ? { fontVariant: ['tabular-nums'] } : null, style]}
      maxFontSizeMultiplier={1.6}
      {...props}
    />
  );
}
