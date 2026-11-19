import { Tooltip as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';

interface TooltipProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  children: ReactElement;
  content: ReactNode;
  side?: ComponentProps<typeof Primitive.Content>['side'];
}

export const Tooltip = memo(function Tooltip({
  children,
  content,
  side = 'top',
  ...props
}: TooltipProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          side={side}
          sideOffset={6}
          data-slot="tooltip"
          className="z-70 max-w-64 rounded-lg border border-border bg-card px-2 py-1 text-caption text-card-foreground shadow-menu"
        >
          {content}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
