import { Separator as Primitive } from 'radix-ui';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type SeparatorProps = WithoutStyleOverrides<ComponentProps<typeof Primitive.Root>> & {
  /** A faint line centered on the boundary, as used by dense task panels. */
  tone?: 'default' | 'subtle';
};

export const Separator = memo(function Separator({
  decorative = true,
  tone = 'default',
  ...props
}: SeparatorProps) {
  return (
    <Primitive.Root
      {...props}
      decorative={decorative}
      data-slot="separator"
      className={cn(
        'shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px',
        tone === 'subtle'
          ? 'bg-divider data-[orientation=horizontal]:-translate-y-[0.5px] data-[orientation=vertical]:-translate-x-[0.5px]'
          : 'bg-border',
      )}
    />
  );
});
