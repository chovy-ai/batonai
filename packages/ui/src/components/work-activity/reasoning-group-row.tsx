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
  const isExpanded = expanded || highlighted;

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
        aria-expanded={isExpanded}
        onClick={onToggle}
        className="group/worklog relative flex min-h-6 w-full cursor-pointer items-center gap-1.5 overflow-hidden rounded-md px-0.5 py-0.5 text-left text-sm leading-relaxed select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          <Brain
            className={cn('size-4', isFailed ? 'text-tool-error-icon/40' : 'text-icon-muted')}
          />
        </span>
        <span className="relative min-w-0 flex-1 overflow-hidden">
          <span className="block truncate text-secondary-label transition-colors group-hover/worklog:text-foreground">
            {isExpanded ? (
              thoughtLine
            ) : (
              <MarkdownContent inline text={thoughtLine} className="text-inherit" />
            )}
          </span>
          <ActivityShimmerOverlay active={isRunning}>
            <span className="block truncate">
              {isExpanded ? (
                thoughtLine
              ) : (
                <MarkdownContent inline text={thoughtLine} className="text-inherit" />
              )}
            </span>
          </ActivityShimmerOverlay>
        </span>
        <LiveElapsedText
          startedAt={startedAt}
          running={isRunning}
          durationMs={durationMs ?? items[0]?.durationMs}
        />
        <span
          aria-hidden
          className={cn(
            'flex size-4 shrink-0 items-center justify-center',
            !isExpanded &&
              'opacity-0 transition-opacity pointer-coarse:opacity-100 group-hover/worklog:opacity-100 group-focus-within/worklog:opacity-100',
          )}
        >
          <ChevronRight
            className={cn(
              'size-3 shrink-0 text-icon-muted opacity-70 transition-transform duration-200',
              isExpanded && 'rotate-90',
            )}
          />
        </span>
      </button>
      {isExpanded && combinedThought ? (
        <WorkLogDetails followLive={isRunning}>
          <MarkdownContent
            text={combinedThought}
            streaming={isRunning}
            className="text-sm leading-relaxed text-foreground"
          />
        </WorkLogDetails>
      ) : null}
    </section>
  );
});
