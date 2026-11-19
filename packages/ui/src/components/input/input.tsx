import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';
import { type FieldSize, fieldSizeStyle, fieldStyle } from '../shared/field-style';

type InputProps = Omit<WithoutStyleOverrides<ComponentProps<'input'>>, 'size'> & {
  size?: FieldSize;
};

export const Input = memo(function Input({ size = 'default', ...props }: InputProps) {
  return <input {...props} data-slot="input" className={cn(fieldStyle, fieldSizeStyle[size])} />;
});
