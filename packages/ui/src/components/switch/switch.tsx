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
        'inline-flex shrink-0 items-center rounded-full border border-border bg-secondary p-px hover:border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        size === 'compact' ? 'h-4 w-7' : 'h-5 w-9',
      )}
    >
      <Primitive.Thumb
        className={cn(
          'block rounded-full border border-border bg-card motion-safe:transition-transform data-[state=checked]:border-transparent data-[state=checked]:bg-primary-foreground',
          size === 'compact'
            ? 'size-3 data-[state=checked]:translate-x-3 rtl:data-[state=checked]:-translate-x-3'
            : 'size-4 data-[state=checked]:translate-x-4 rtl:data-[state=checked]:-translate-x-4',
        )}
      />
    </Primitive.Root>
  );
});
