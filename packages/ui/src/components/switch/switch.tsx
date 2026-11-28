import { Switch as Primitive } from 'radix-ui';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type SwitchProps = WithoutStyleOverrides<ComponentProps<typeof Primitive.Root>> & {
  size?: 'default' | 'compact';
  appearance?: 'default' | 'tonal';
};

export const Switch = memo(function Switch({
  size = 'default',
  appearance = 'default',
  ...props
}: SwitchProps) {
  return (
    <Primitive.Root
      {...props}
      data-slot="switch"
      className={cn(
        'inline-flex shrink-0 items-center rounded-full bg-muted p-0.5 ring-shadow-control outline-none focus-visible:ring-shadow-task-selection aria-invalid:ring-shadow-danger disabled:cursor-not-allowed disabled:opacity-50 enabled:data-[state=unchecked]:hover:bg-secondary data-[state=checked]:not-aria-invalid:ring-shadow-accent data-[state=checked]:bg-accent',
        size === 'compact'
          ? 'h-4.25 w-7.5 border-0 p-0.5 bg-(--baton-switch-compact-track) shadow-none'
          : 'h-5 w-9',
        appearance === 'tonal' &&
          'bg-(--baton-switch-tonal-track) p-(--baton-switch-tonal-inset) shadow-none data-[state=checked]:not-aria-invalid:shadow-none',
      )}
    >
      <Primitive.Thumb
        className={cn(
          'block rounded-full ring-shadow-control bg-input motion-safe:transition-transform data-[state=checked]:shadow-none data-[state=checked]:bg-accent-foreground',
          size === 'compact'
            ? 'size-3.25 border-0 bg-(--baton-switch-compact-thumb) shadow-none data-[state=checked]:translate-x-3.25 rtl:data-[state=checked]:-translate-x-3.25'
            : 'size-4 data-[state=checked]:translate-x-4 rtl:data-[state=checked]:-translate-x-4',
          appearance === 'tonal' &&
            'size-3.75 bg-(--baton-switch-tonal-thumb) shadow-none data-[state=checked]:bg-(--baton-switch-tonal-thumb)',
        )}
      />
    </Primitive.Root>
  );
});
