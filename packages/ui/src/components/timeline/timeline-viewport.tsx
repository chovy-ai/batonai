import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';

export interface TimelineViewportLabels {
  readonly loadOlder: string;
  readonly loadingOlder: string;
  readonly jumpToBottom: string;
}

export interface TimelineViewportProps {
  readonly children: ReactNode;
  readonly autoFollowKey?: string | number;
  readonly hasOlder?: boolean;
  readonly loadingOlder?: boolean;
  readonly labels: TimelineViewportLabels;
  readonly onLoadOlder?: () => void;
  readonly className?: string;
}

const BOTTOM_THRESHOLD_PX = 80;

export const TimelineViewport = memo(function TimelineViewport({
  children,
  autoFollowKey,
  hasOlder = false,
  loadingOlder = false,
  labels,
  onLoadOlder,
  className,
}: TimelineViewportProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedToBottomRef = useRef(true);
  const [showJumpButton, setShowJumpButton] = useState(false);

  const handleScroll = usePersistCallback(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    const distanceFromBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
    const isNearBottom = distanceFromBottom <= BOTTOM_THRESHOLD_PX;
    pinnedToBottomRef.current = isNearBottom;
    setShowJumpButton(!isNearBottom);
  });

  const handleJumpToBottom = usePersistCallback(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    pinnedToBottomRef.current = true;
    setShowJumpButton(false);
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  });

  useEffect(() => {
    if (autoFollowKey === undefined) {
      return;
    }
    const element = scrollRef.current;
    if (!element || !pinnedToBottomRef.current) {
      return;
    }
    element.scrollTop = element.scrollHeight;
  }, [autoFollowKey]);

  return (
    <div
      data-slot="timeline-viewport"
      className={cn('relative flex min-h-0 flex-1 flex-col', className)}
    >
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-6"
      >
        <div className="mx-auto flex w-full max-w-(--baton-chat-content-max-width) flex-col gap-4">
          {hasOlder && onLoadOlder ? (
            <div className="flex justify-center">
              <Button variant="outline" size="xs" disabled={loadingOlder} onClick={onLoadOlder}>
                {loadingOlder ? <Spinner className="size-3" /> : null}
                <span>{loadingOlder ? labels.loadingOlder : labels.loadOlder}</span>
              </Button>
            </div>
          ) : null}
          {children}
        </div>
      </div>

      {showJumpButton ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={labels.jumpToBottom}
            onClick={handleJumpToBottom}
            className="pointer-events-auto size-8 rounded-full border-border/80 bg-card text-foreground shadow-sm hover:bg-accent dark:bg-surface-raised"
          >
            <ArrowDown className="size-4" aria-hidden />
          </Button>
        </div>
      ) : null}
    </div>
  );
});
