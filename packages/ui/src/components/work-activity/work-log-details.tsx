import { memo, type ReactNode, type UIEvent, useLayoutEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';

const LIVE_EDGE_PX = 8;

export interface WorkLogDetailsProps {
  readonly children: ReactNode;
  readonly kind?: 'text' | 'panel' | 'compact-panel' | 'media';
  readonly followLive?: boolean;
  readonly className?: string;
}

export const WorkLogDetails = memo(function WorkLogDetails({
  children,
  kind = 'text',
  followLive = false,
  className,
}: WorkLogDetailsProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const atLiveEdgeRef = useRef(true);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (followLive && atLiveEdgeRef.current && scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  });

  const handleScroll = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
    atLiveEdgeRef.current = scrollHeight - scrollTop - clientHeight <= LIVE_EDGE_PX;
  });

  return (
    <div
      ref={scrollerRef}
      data-slot="work-log-details"
      onScroll={handleScroll}
      className={cn(
        'cursor-auto',
        kind === 'text'
          ? 'ms-7 flex max-h-96 flex-col gap-3 overflow-auto px-0.5 py-1 text-sm select-text'
          : kind === 'panel'
            ? 'ms-7.5 mt-0.5 mb-1.5 pb-2'
            : kind === 'compact-panel'
              ? 'ms-7.5 my-0.5'
              : 'ms-7.5 mt-1',
        className,
      )}
    >
      {children}
    </div>
  );
});
