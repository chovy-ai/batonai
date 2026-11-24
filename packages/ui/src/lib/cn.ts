import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Register the type scale from tokens.css. Unregistered, tailwind-merge reads `text-caption`
// as a text color and drops it whenever a real color such as `text-muted-foreground` follows.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'micro',
        'meta',
        'caption',
        'label',
        'body',
        'conversation',
        'prompt',
        'prompt-touch',
        'code',
        'inline-code',
        'section',
        'title',
        'heading',
        'display',
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
