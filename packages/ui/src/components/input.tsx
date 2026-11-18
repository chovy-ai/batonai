import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../lib/component-props';
import { fieldStyle } from './field-style';

const inputHeights = {
  sm: 'h-[var(--baton-control-height-sm)]',
  default: 'h-[var(--baton-control-height-md)]',
  lg: 'h-[var(--baton-control-height-lg)]',
} as const;

type InputProps = Omit<WithoutStyleOverrides<ComponentProps<'input'>>, 'size'> & {
  size?: keyof typeof inputHeights;
};

export const Input = memo(function Input({ size = 'default', ...props }: InputProps) {
  return <input {...props} data-slot="input" className={`${fieldStyle} ${inputHeights[size]}`} />;
});
