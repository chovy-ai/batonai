import { Switch as Primitive } from 'radix-ui';
import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type SwitchProps = WithoutStyleOverrides<ComponentProps<typeof Primitive.Root>>;

export const Switch = memo(function Switch(props: SwitchProps) {
  return (
    <Primitive.Root
      {...props}
      data-slot="switch"
      className="inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border bg-secondary p-px hover:border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary"
    >
      <Primitive.Thumb className="block size-4 rounded-full border border-border bg-card motion-safe:transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:border-transparent data-[state=checked]:bg-primary-foreground rtl:data-[state=checked]:-translate-x-4" />
    </Primitive.Root>
  );
});
