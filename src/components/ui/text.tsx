import { createContext, useContext } from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { cn } from '@/lib/cn';

/** Lets a parent (a Button, a Badge) set the default look of the text inside it. */
export const TextClassContext = createContext<string | undefined>(undefined);

export interface TextProps2 extends TextProps {
  className?: string;
}

/** Text in Inter, in the app's foreground colour, styled with classes. */
export function Text({ className, ...props }: TextProps2) {
  const inherited = useContext(TextClassContext);
  return <RNText className={cn('font-normal text-base text-fg', inherited, className)} {...props} />;
}
