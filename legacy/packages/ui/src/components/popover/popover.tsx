import { Popover as Primitive } from 'radix-ui';
import {
  type ComponentProps,
  memo,
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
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
  triggerTooltip?: ReactNode;
  onOpenAutoFocus?: ComponentProps<typeof Primitive.Content>['onOpenAutoFocus'];
  onCloseAutoFocus?: ComponentProps<typeof Primitive.Content>['onCloseAutoFocus'];
  onInteractOutside?: ComponentProps<typeof Primitive.Content>['onInteractOutside'];
  sideOffset?: number;
  padding?: 'default' | 'none';
  elevation?: 'sm' | 'md';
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
  triggerTooltip,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onInteractOutside,
  sideOffset = 6,
  padding = 'default',
  elevation = 'md',
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: PopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen ?? false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const isOpen = open ?? uncontrolledOpen;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const detached = useRef(false);
  const restoringFocus = useRef(false);
  const changeTooltipOpen = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen || !restoringFocus.current) {
      setTooltipOpen(nextOpen);
    }
  });

  const changeOpen = usePersistCallback((nextOpen: boolean) => {
    if (nextOpen) {
      detached.current = false;
    }
    if (open === undefined) {
      setUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  });

  useEffect(() => {
    const anchor = triggerRef.current;
    if (!isOpen || anchorRef || !anchor || typeof IntersectionObserver === 'undefined') {
      return;
    }
    detached.current = false;
    const observer = new IntersectionObserver((entries) => {
      // A single delivery can contain both visibility changes for the anchor.
      const entry = entries.at(-1);
      if (entry && !entry.isIntersecting) {
        detached.current = true;
        changeOpen(false);
      }
    });
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [isOpen, anchorRef]);

  const restoreFocus = usePersistCallback((event: Event) => {
    // Radix focuses the trigger synchronously after this callback. That return
    // must not reopen a tooltip over the next action; later hover/Tab still can.
    restoringFocus.current = true;
    setTooltipOpen(false);
    queueMicrotask(() => {
      restoringFocus.current = false;
    });
    onCloseAutoFocus?.(event);
    if (detached.current) {
      event.preventDefault();
    }
  });

  const popoverTrigger = (
    <Primitive.Trigger asChild ref={triggerRef}>
      {trigger}
    </Primitive.Trigger>
  );

  return (
    <Primitive.Root {...props} open={isOpen} onOpenChange={changeOpen}>
      {anchorRef && <Primitive.Anchor virtualRef={anchorRef} />}
      {showTriggerTooltip || triggerTooltip !== undefined ? (
        <TooltipProvider>
          <Tooltip
            content={triggerTooltip ?? label}
            align={align}
            open={!isOpen && tooltipOpen}
            onOpenChange={changeTooltipOpen}
          >
            {popoverTrigger}
          </Tooltip>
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
          onCloseAutoFocus={restoreFocus}
          onInteractOutside={onInteractOutside}
          sideOffset={sideOffset}
          collisionPadding={8}
          data-slot="popover"
          className={cn(
            floatingMenuStyle,
            elevation === 'sm' && 'shadow-panel-sm',
            'baton-scrollbar max-h-(--radix-popover-content-available-height) max-w-(--radix-popover-content-available-width) overflow-x-hidden overflow-y-auto overscroll-contain',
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
