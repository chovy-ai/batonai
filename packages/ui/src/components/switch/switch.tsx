import { Switch as Primitive } from 'radix-ui';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type SwitchProps = WithoutStyleOverrides<ComponentProps<typeof Primitive.Root>> & {
  size?: 'default' | 'compact';
};

export const Switch = memo(function Switch({ size = 'default', ...props }: SwitchProps) {
  return (
    <Primitive.Root
      {...props}
      data-slot="switch"
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border border-control bg-muted p-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-50 enabled:data-[state=unchecked]:hover:bg-secondary data-[state=checked]:not-aria-invalid:border-accent data-[state=checked]:bg-accent',
        size === 'compact' ? 'h-4 w-7' : 'h-5 w-9',
      )}
    >
      <Primitive.Thumb
        className={cn(
          'block rounded-full border border-control bg-input motion-safe:transition-transform data-[state=checked]:border-transparent data-[state=checked]:bg-accent-foreground',
          size === 'compact'
            ? 'size-3 data-[state=checked]:translate-x-3 rtl:data-[state=checked]:-translate-x-3'
            : 'size-4 data-[state=checked]:translate-x-4 rtl:data-[state=checked]:-translate-x-4',
        )}
      />
    </Primitive.Root>
  );
});
