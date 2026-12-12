import { memo, type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { Popover } from '../popover/popover';
import type { PopoverCreateHandle } from '../popover/popover-create-handle';
import { PopoverPopup } from '../popover/popover-popup';
import { ScrollArea } from '../scroll-area/scroll-area';

const POPOVER_COLLISION_AVOIDANCE = {
  side: 'shift',
  align: 'shift',
  fallbackAxisSide: 'none',
} as const;

export type ThreadDetailsCardMode = 'inline' | 'popover' | 'embedded';

export interface ThreadDetailsCardProps {
  readonly mode?: ThreadDetailsCardMode;
  readonly open?: boolean;
  readonly ariaLabel: string;
  readonly popoverHandle?: ReturnType<typeof PopoverCreateHandle>;
  readonly popoverAnchor?: RefObject<Element | null>;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onContextMenuPoint?: (point: { x: number; y: number }) => void;
  readonly className?: string;
  readonly children: ReactNode;
}

export const ThreadDetailsCard = memo(function ThreadDetailsCard({
  mode = 'embedded',
  open = true,
  ariaLabel,
  popoverHandle,
  popoverAnchor,
  onOpenChange,
  onContextMenuPoint,
  className,
  children,
}: ThreadDetailsCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = cardRef.current;
    if (!element || !onContextMenuPoint) {
      return;
    }
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      onContextMenuPoint({ x: event.clientX, y: event.clientY });
    };
    element.addEventListener('contextmenu', handleContextMenu);
    return () => element.removeEventListener('contextmenu', handleContextMenu);
  }, [onContextMenuPoint]);

  const card = (
    <div
      ref={cardRef}
      data-slot="thread-details-card"
      data-thread-details-card=""
      className={cn(
        'dropdown-glass isolate contain-paint grid max-h-full grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl shadow-lg shadow-scrim/15 dark:shadow-scrim/45',
        mode === 'popover' &&
          'max-h-[min(calc(100dvh-6.5rem),calc(var(--available-height,100dvh)-1rem))]',
        className,
      )}
    >
      <ScrollArea scrollFade className="min-h-0">
        <div>{children}</div>
      </ScrollArea>
    </div>
  );

  if (mode === 'embedded') {
    if (!open) {
      return null;
    }
    return (
      <aside
        aria-label={ariaLabel}
        data-slot="conversation-details-panel"
        data-thread-details-panel="embedded"
        className="w-(--baton-conversation-details-panel-width) shrink-0 max-h-full"
      >
        {card}
      </aside>
    );
  }

  return (
    <Popover handle={popoverHandle} open={mode === 'popover' && open} onOpenChange={onOpenChange}>
      {mode === 'inline' && open ? (
        <aside
          aria-label={ariaLabel}
          data-slot="conversation-details-panel"
          data-thread-details-panel="inline"
          className="absolute top-3 right-3 z-20 max-h-[calc(100%-1.5rem)] w-(--baton-conversation-details-panel-width)"
        >
          {card}
        </aside>
      ) : null}
      <PopoverPopup
        role="dialog"
        aria-label={ariaLabel}
        anchor={popoverAnchor}
        align="end"
        alignOffset={4}
        collisionAvoidance={POPOVER_COLLISION_AVOIDANCE}
        side="bottom"
        sideOffset={4}
        variant="panel"
        padding="none"
      >
        {mode === 'popover' ? (
          <div data-slot="conversation-details-panel" data-thread-details-panel="popover">
            {card}
          </div>
        ) : null}
      </PopoverPopup>
    </Popover>
  );
});
