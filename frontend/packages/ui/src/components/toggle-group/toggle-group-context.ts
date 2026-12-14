import type { VariantProps } from 'class-variance-authority';
import { createContext } from 'react';
import type { toggleVariants } from '../toggle/toggle-variants';

export const ToggleGroupContext = createContext<VariantProps<typeof toggleVariants>>({
  size: 'default',
  variant: 'default',
});
