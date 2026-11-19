import { Popover as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { floatingMenuStyle } from '../shared/overlay-styles';

interface PopoverProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger: ReactElement;
  children: ReactNode;
  label: string;
  align?: ComponentProps<typeof Primitive.Content>['align'];
  side?: ComponentProps<typeof Primitive.Content>['side'];
  padding?: 'default' | 'none';
}

export const Popover = memo(function Popover({
  trigger,
  children,
  label,
  align = 'start',
  side = 'bottom',
  padding = 'default',
  ...props
}: PopoverProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          aria-label={label}
          align={align}
          side={side}
          sideOffset={6}
          collisionPadding={8}
          data-slot="popover"
          className={cn(
            floatingMenuStyle,
            'baton-scrollbar max-h-(--radix-popover-content-available-height) max-w-(--radix-popover-content-available-width) overflow-auto overscroll-contain rounded-lg',
            padding === 'none' ? 'p-0' : 'p-3',
          )}
        >
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
