import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['2xs', '3xs', '4xs', '5xs'],
    },
    classGroups: {
      'bg-image': [{ bg: ['composer-seam-below', 'composer-seam-above'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
