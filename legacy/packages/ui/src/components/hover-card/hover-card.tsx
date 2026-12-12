import { HoverCard as Primitive } from 'radix-ui';
import { memo, type ReactElement, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { floatingMenuStyle } from '../shared/overlay-styles';

interface HoverCardProps {
  trigger: ReactElement;
  children: ReactNode;
  label: string;
}

/** A read-only preview that also opens when the trigger receives keyboard focus. */
export const HoverCard = memo(function HoverCard({ trigger, children, label }: HoverCardProps) {
  return (
    <Primitive.Root openDelay={300} closeDelay={160}>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          aria-label={label}
          role="group"
          data-slot="hover-card"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className={cn(
            floatingMenuStyle,
            'w-64 max-w-(--radix-hover-card-content-available-width) p-3',
          )}
        >
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
