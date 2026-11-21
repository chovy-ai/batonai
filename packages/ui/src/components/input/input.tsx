import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';
import {
  type FieldAppearance,
  type FieldSize,
  fieldSizeStyle,
  fieldStyle,
  plainFieldStyle,
} from '../shared/field-style';

type InputProps = Omit<WithoutStyleOverrides<ComponentProps<'input'>>, 'size'> & {
  size?: FieldSize;
  appearance?: FieldAppearance;
};

export const Input = memo(function Input({
  size = 'default',
  appearance = 'default',
  ...props
}: InputProps) {
  return (
    <input
      {...props}
      data-slot="input"
      className={cn(
        appearance === 'plain' ? `${plainFieldStyle} text-section font-medium` : fieldStyle,
        fieldSizeStyle[size],
      )}
    />
  );
});
