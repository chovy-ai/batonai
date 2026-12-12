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
  appearance?:
    | FieldAppearance
    | 'inline'
    | 'code'
    | 'code-with-action'
    | 'task-title'
    | 'profile-name';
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
        appearance === 'task-title'
          ? `${plainFieldStyle} relative -top-px h-8 px-0 text-title font-semibold`
          : appearance === 'plain'
            ? `${plainFieldStyle} text-section font-medium`
            : appearance === 'inline'
              ? `${plainFieldStyle} px-2 text-caption placeholder:text-muted-foreground/70`
              : fieldStyle,
        fieldSizeStyle[size],
        appearance === 'code' || appearance === 'code-with-action'
          ? 'font-mono text-caption'
          : undefined,
        appearance === 'code-with-action' && 'pr-8',
        appearance === 'profile-name' && 'pt-1.25 pb-1.75 font-medium',
      )}
    />
  );
});
