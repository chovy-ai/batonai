import { memo } from 'react';
import { Brain, ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { MarkdownContent } from '../markdown/markdown-content';
import { ActivityShimmerOverlay } from './activity-shimmer';
import { LiveElapsedText } from './live-elapsed-text';
import { extractLiveThoughtLine } from './tool-classification';
import type { WorkItemView } from './work-item-types';
import { WorkLogDetails } from './work-log-details';

export interface ReasoningGroupRowProps {
  readonly items: readonly WorkItemView[];
  readonly isRunning: boolean;
  readonly isFailed: boolean;
  readonly startedAt?: string;
  readonly durationMs?: number;
  readonly expanded: boolean;
  readonly highlighted: boolean;
  readonly onToggle: () => void;
}

export const ReasoningGroupRow = memo(function ReasoningGroupRow({
  items,
  isRunning,
  isFailed,
  startedAt,
  durationMs,
  expanded,
  highlighted,
  onToggle,
}: ReasoningGroupRowProps) {
  const combinedThought = items
    .map((item) => item.text ?? '')
    .filter((text) => text.trim().length > 0)
    .join('\n\n');
  const thoughtLine =
    extractLiveThoughtLine(combinedThought, isRunning) || (isRunning ? 'Thinking…' : 'Thought');

  return (
    <section
      data-slot="work-activity-group"
      data-reasoning-group="true"
      className={cn(
        'flex min-w-0 flex-col pb-1',
        highlighted && 'rounded-md bg-accent/40 ring-1 ring-ring',
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="group/worklog relative flex min-h-6 w-full cursor-pointer items-center gap-1.5 overflow-hidden rounded-md px-0.5 py-0.5 text-left text-sm leading-relaxed select-none transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          <Brain
            className={cn('size-3.5', isFailed ? 'text-tool-error-icon/40' : 'text-icon-muted')}
          />
        </span>
        <span className="relative min-w-0 flex-1 overflow-hidden">
          <span className="block truncate text-secondary-label transition-colors group-hover/worklog:text-foreground">
            {thoughtLine}
          </span>
          <ActivityShimmerOverlay active={isRunning}>
            <span className="block truncate">{thoughtLine}</span>
          </ActivityShimmerOverlay>
        </span>
        <LiveElapsedText
          startedAt={startedAt}
          running={isRunning}
          durationMs={durationMs ?? items[0]?.durationMs}
        />
        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 text-muted-foreground/70 transition-transform',
            expanded && 'rotate-90',
          )}
        />
      </button>
      {expanded && combinedThought ? (
        <WorkLogDetails followLive={isRunning}>
          <MarkdownContent
            text={combinedThought}
            streaming={isRunning}
            className="text-xs leading-relaxed text-secondary-label"
          />
        </WorkLogDetails>
      ) : null}
    </section>
  );
});
