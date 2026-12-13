import { memo } from 'react';
import { cn } from '../../lib/cn';
import {
  resolveTimelineMinimapTopPercent,
  type TimelineMinimapItem,
  type TimelineMinimapMark,
} from './timeline-minimap-logic';

export interface TimelineMinimapMarksProps {
  readonly marks: readonly TimelineMinimapMark[];
  readonly markCount: number;
  readonly activeMarkIndex: number | null;
  readonly activeItem?: TimelineMinimapItem;
  readonly activeTopPercent: number;
  readonly fallbackUserLabel: string;
  readonly stripMap?: Map<string, HTMLSpanElement>;
}

function resolveMarkScaleClass(dist: number | null): string {
  if (dist === 0) {
    return 'scale-x-100 bg-muted-foreground/60';
  }
  if (dist === 1) {
    return 'scale-x-[0.667] bg-muted-foreground/25';
  }
  if (dist === 2) {
    return 'scale-x-[0.417] bg-muted-foreground/25';
  }
  return 'scale-x-[0.333] bg-muted-foreground/25';
}

export const TimelineMinimapMarks = memo(function TimelineMinimapMarks({
  marks,
  markCount,
  activeMarkIndex,
  activeItem,
  activeTopPercent,
  fallbackUserLabel,
  stripMap,
}: TimelineMinimapMarksProps) {
  return (
    <>
      {marks.map((mark, index) => {
        const dist = activeMarkIndex === null ? null : Math.abs(index - activeMarkIndex);
        return (
          <span
            key={mark.items[0]?.id ?? index}
            aria-hidden="true"
            data-minimap-strip=""
            data-in-view={mark.inView ? 'true' : 'false'}
            ref={
              stripMap
                ? (node) => {
                    if (!node) {
                      return;
                    }
                    for (const item of mark.items) {
                      stripMap.set(item.id, node);
                    }
                    return () => {
                      for (const item of mark.items) {
                        if (stripMap.get(item.id) === node) {
                          stripMap.delete(item.id);
                        }
                      }
                    };
                  }
                : undefined
            }
            className={cn(
              'pointer-events-none absolute left-0 h-0.5 w-6 origin-left -translate-y-1/2 rounded-full transition-transform duration-150 after:absolute after:inset-0 after:rounded-full after:bg-foreground/55 after:opacity-0 after:transition-opacity after:duration-150 data-[in-view=true]:after:opacity-100',
              resolveMarkScaleClass(dist),
            )}
            style={{ top: `${resolveTimelineMinimapTopPercent(index, markCount)}%` }}
          />
        );
      })}
      {activeItem ? (
        <span
          className="pointer-events-none absolute left-8 w-80 -translate-y-1/2"
          style={{ top: `${activeTopPercent}%` }}
        >
          <span className="dropdown-glass block rounded-xl p-3 text-left text-popover-foreground shadow-xl shadow-scrim/25">
            <span className="block truncate text-sm font-medium leading-5">
              {activeItem.userText || fallbackUserLabel}
            </span>
            {activeItem.assistantText ? (
              <span className="mt-1 line-clamp-3 text-sm leading-5 text-muted-foreground">
                {activeItem.assistantText}
              </span>
            ) : null}
          </span>
        </span>
      ) : null}
    </>
  );
});
