import { Checkbox as Primitive } from 'radix-ui';
import { type ComponentProps, memo } from 'react';
import { Check, Minus } from '../../icons';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type CheckboxProps = WithoutStyleOverrides<ComponentProps<typeof Primitive.Root>> & {
  size?: 'default' | 'xs';
};

export const Checkbox = memo(function Checkbox({ size = 'default', ...props }: CheckboxProps) {
  const iconSize = size === 'xs' ? 9 : 12;
  return (
    <Primitive.Root
      {...props}
      data-slot="checkbox"
      data-size={size}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-sm border border-control bg-input text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-50 enabled:data-[state=unchecked]:hover:bg-muted data-[state=checked]:not-aria-invalid:border-accent data-[state=checked]:bg-accent data-[state=indeterminate]:not-aria-invalid:border-accent data-[state=indeterminate]:bg-accent',
        size === 'xs' ? 'size-3.5' : 'size-4',
      )}
    >
      <Primitive.Indicator className="group">
        <Check
          size={iconSize}
          aria-hidden="true"
          className="group-data-[state=indeterminate]:hidden"
        />
        <Minus size={iconSize} aria-hidden="true" className="group-data-[state=checked]:hidden" />
      </Primitive.Indicator>
    </Primitive.Root>
  );
});
