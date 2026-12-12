import { Tooltip as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';

interface TooltipProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  children: ReactElement;
  content: ReactNode;
  side?: ComponentProps<typeof Primitive.Content>['side'];
  align?: ComponentProps<typeof Primitive.Content>['align'];
}

export const Tooltip = memo(function Tooltip({
  children,
  content,
  side = 'top',
  align = 'center',
  ...props
}: TooltipProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          data-slot="tooltip"
          className="z-70 max-w-64 rounded-md bg-popover px-2 py-1 text-caption leading-snug text-popover-foreground shadow-panel-sm forced-colors:border forced-colors:border-border motion-safe:animate-[baton-overlay-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)]"
        >
          {content}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
