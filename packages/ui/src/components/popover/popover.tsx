import { Popover as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { floatingMenuStyle } from '../shared/overlay-styles';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';

interface PopoverProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger: ReactElement;
  children: ReactNode;
  label: string;
  align?: ComponentProps<typeof Primitive.Content>['align'];
  side?: ComponentProps<typeof Primitive.Content>['side'];
  anchorRef?: ComponentProps<typeof Primitive.Anchor>['virtualRef'];
  matchAnchorWidth?: boolean;
  showTriggerTooltip?: boolean;
  onOpenAutoFocus?: ComponentProps<typeof Primitive.Content>['onOpenAutoFocus'];
  onCloseAutoFocus?: ComponentProps<typeof Primitive.Content>['onCloseAutoFocus'];
  onInteractOutside?: ComponentProps<typeof Primitive.Content>['onInteractOutside'];
  sideOffset?: number;
  padding?: 'default' | 'none';
}

export const Popover = memo(function Popover({
  trigger,
  children,
  label,
  align = 'start',
  side = 'bottom',
  anchorRef,
  matchAnchorWidth = false,
  showTriggerTooltip = false,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onInteractOutside,
  sideOffset = 6,
  padding = 'default',
  ...props
}: PopoverProps) {
  const popoverTrigger = <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>;

  return (
    <Primitive.Root {...props}>
      {anchorRef && <Primitive.Anchor virtualRef={anchorRef} />}
      {showTriggerTooltip ? (
        <TooltipProvider>
          <Tooltip content={label}>{popoverTrigger}</Tooltip>
        </TooltipProvider>
      ) : (
        popoverTrigger
      )}
      <Primitive.Portal>
        <Primitive.Content
          aria-label={label}
          align={align}
          side={side}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          onInteractOutside={onInteractOutside}
          sideOffset={sideOffset}
          collisionPadding={8}
          data-slot="popover"
          className={cn(
            floatingMenuStyle,
            'baton-scrollbar max-h-(--radix-popover-content-available-height) max-w-(--radix-popover-content-available-width) overflow-auto overscroll-contain rounded-lg',
            matchAnchorWidth && 'w-(--radix-popover-trigger-width)',
            padding === 'none' ? 'p-0' : 'p-3',
          )}
        >
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
