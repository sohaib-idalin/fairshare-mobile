import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Our own type roles and colours, so tailwind-merge knows `text-title` is a
// size and `text-muted-fg` a colour and keeps the right one of each.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['display', 'headline', 'title-lg', 'title', 'label'] }],
      'text-color': [{ text: ['fg', 'muted-fg', 'primary', 'primary-fg', 'debt', 'credit', 'warn', 'bg', 'surface'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
