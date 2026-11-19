import { Separator as Primitive } from 'radix-ui';
import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type SeparatorProps = WithoutStyleOverrides<ComponentProps<typeof Primitive.Root>>;

export const Separator = memo(function Separator({ decorative = true, ...props }: SeparatorProps) {
  return (
    <Primitive.Root
      {...props}
      decorative={decorative}
      data-slot="separator"
      className="shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px"
    />
  );
});
