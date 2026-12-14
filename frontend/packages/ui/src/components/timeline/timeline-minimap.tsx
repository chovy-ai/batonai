import { memo } from 'react';
import { cn } from '../../lib/cn';
import {
  resolveTimelineMinimapHasPersistentGutter,
  resolveTimelineMinimapHeightStyle,
  resolveTimelineMinimapHitStrip,
  resolveTimelineMinimapNavigationInteractive,
  type TimelineMinimapItem,
} from './timeline-minimap-logic';
import { TimelineMinimapMarks } from './timeline-minimap-marks';
import { TimelineMinimapNavButton } from './timeline-minimap-nav-button';
import { useTimelineMinimapState } from './use-timeline-minimap-state';

export interface TimelineMinimapProps {
  readonly items: readonly TimelineMinimapItem[];
  readonly visibleStart?: number | null;
  readonly visibleEnd?: number | null;
  readonly atEnd?: boolean;
  readonly sideGutter?: number;
  readonly stripMap?: Map<string, HTMLSpanElement>;
  readonly previousLabel?: string;
  readonly nextLabel?: string;
  readonly fallbackUserLabel?: string;
  readonly onSelect: (item: TimelineMinimapItem) => void;
  readonly onWheel?: (event: WheelEvent) => void;
}

export const TimelineMinimap = memo(function TimelineMinimap({
  items,
  visibleStart = null,
  visibleEnd = null,
  atEnd = false,
  sideGutter = 64,
  stripMap,
  previousLabel = 'Previous turn',
  nextLabel = 'Next turn',
  fallbackUserLabel = 'User message',
  onSelect,
  onWheel,
}: TimelineMinimapProps) {
  const state = useTimelineMinimapState({
    items,
    visibleStart,
    visibleEnd,
    atEnd,
    onSelect,
    onWheel,
  });

  if (!state.visible) {
    return null;
  }

  const hasPersistentGutter = resolveTimelineMinimapHasPersistentGutter(sideGutter);
  const hitStrip = resolveTimelineMinimapHitStrip(sideGutter);
  const navInteractive =
    resolveTimelineMinimapNavigationInteractive(hitStrip.width) && !state.passThrough;

  return (
    <div
      ref={state.rootRef}
      data-slot="timeline-minimap"
      data-persistent-gutter={hasPersistentGutter ? 'true' : 'false'}
      className={cn(
        'group/minimap pointer-events-none absolute inset-y-0 left-0 z-40 w-18 select-none',
        hasPersistentGutter
          ? 'opacity-100'
          : 'hidden opacity-0 transition-opacity duration-150 hover:opacity-100 focus-within:opacity-100 [@media(pointer:fine)]:block',
      )}
    >
      <div
        ref={state.railRef}
        className={cn(
          'absolute top-1/2 -translate-y-1/2',
          hitStrip.width > 0 && !state.passThrough ? 'pointer-events-auto' : 'pointer-events-none',
        )}
        style={{
          height: resolveTimelineMinimapHeightStyle(items.length),
          left: hitStrip.left,
          width: hitStrip.width,
        }}
      >
        <TimelineMinimapNavButton
          direction="previous"
          label={previousLabel}
          disabled={!state.previousItem}
          interactive={navInteractive}
          onClick={state.handleSelectPrev}
        />
        <button
          type="button"
          aria-label={`Jump to message: ${state.activeItem?.userText || fallbackUserLabel}`}
          onFocus={state.handleFocus}
          onBlur={state.handleBlur}
          onMouseLeave={state.handleBlur}
          onMouseMove={state.handleMouseMove}
          onMouseDown={state.handleMouseDown}
          onClick={state.handleClick}
          onKeyDownCapture={state.handleKeyDownCapture}
          onKeyDown={state.handleKeyDown}
          className="absolute inset-y-0 left-0 w-full cursor-pointer bg-transparent before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
        >
          <TimelineMinimapMarks
            marks={state.marks}
            markCount={state.markCount}
            activeMarkIndex={state.activeMarkIndex}
            activeItem={state.activeItem}
            activeTopPercent={state.activeTopPercent}
            fallbackUserLabel={fallbackUserLabel}
            stripMap={stripMap}
          />
        </button>
        <TimelineMinimapNavButton
          direction="next"
          label={nextLabel}
          disabled={!state.nextItem}
          interactive={navInteractive}
          onClick={state.handleSelectNext}
        />
      </div>
    </div>
  );
});
