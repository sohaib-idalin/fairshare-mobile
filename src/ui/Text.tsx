import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { cn } from './cn';

export type TextVariant = 'display' | 'headline' | 'title-lg' | 'title' | 'body' | 'label' | 'caption';
export type TextTone = 'fg' | 'muted' | 'primary' | 'debt' | 'credit' | 'warn' | 'on-primary';
type Weight = 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';

const variantClass: Record<TextVariant, string> = {
  display: 'text-display',
  headline: 'text-headline',
  'title-lg': 'text-title-lg',
  title: 'text-title',
  body: 'text-body',
  label: 'text-label',
  caption: 'text-caption',
};

/** Titles and amounts are set in Bricolage Grotesque, everything else in Instrument Sans. */
const DISPLAY_VARIANTS = new Set<TextVariant>(['display', 'headline', 'title-lg', 'title']);
const defaultWeight: Record<TextVariant, Weight> = {
  display: 'extrabold',
  headline: 'bold',
  'title-lg': 'bold',
  title: 'semibold',
  body: 'normal',
  label: 'medium',
  caption: 'normal',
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
// Bricolage has no regular cut in the app: a "normal" title reads as medium.
const displayWeightClass: Record<Weight, string> = {
  normal: 'font-display-medium',
  medium: 'font-display-medium',
  semibold: 'font-display-semibold',
  bold: 'font-display-bold',
  extrabold: 'font-display-extrabold',
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  weight?: Weight;
  /** Figures of equal width, so amounts line up in columns. */
  tabular?: boolean;
  className?: string;
}

/** All text in the app goes through this, so every line has a typeface and a type role. */
export function Text({ variant = 'body', tone = 'fg', weight, tabular, className, style, ...props }: TextProps) {
  return (
    <RNText
      className={cn(
        variantClass[variant],
        toneClass[tone],
        (DISPLAY_VARIANTS.has(variant) ? displayWeightClass : weightClass)[weight ?? defaultWeight[variant]],
        className,
      )}
      style={[tabular ? { fontVariant: ['tabular-nums'] } : null, style]}
      maxFontSizeMultiplier={1.6}
      {...props}
    />
  );
}
