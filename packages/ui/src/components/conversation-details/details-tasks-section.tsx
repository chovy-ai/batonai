import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronDown, Circle, CircleDot } from '../../icons';
import { cn } from '../../lib/cn';
import type { ParsedTodoItem } from '../work-activity/todo-write-parser';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsSection } from './thread-details-section';

function resolveTodoStatusLabel(status: ParsedTodoItem['status']): string {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'in_progress':
      return 'Running';
    default:
      return 'Pending';
  }
}

export interface DetailsTasksSectionProps {
  readonly todos: readonly ParsedTodoItem[];
  readonly title: string;
  readonly allDoneLabel: string;
  readonly compact?: boolean;
}

export const DetailsTasksSection = memo(function DetailsTasksSection({
  todos,
  title,
  allDoneLabel,
  compact = false,
}: DetailsTasksSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const handleToggle = usePersistCallback(() => setExpanded((prev) => !prev));

  if (todos.length === 0) {
    return null;
  }

  const doneCount = todos.filter((item) => item.status === 'completed').length;
  const currentStep =
    todos.find((item) => item.status === 'in_progress') ??
    todos.find((item) => item.status === 'pending');
  const currentStepText = currentStep
    ? currentStep.status === 'in_progress' && currentStep.activeForm
      ? currentStep.activeForm
      : currentStep.content
    : allDoneLabel;
  const countNode = (
    <span
      className={cn(
        'text-2xs font-medium tabular-nums',
        doneCount === todos.length ? 'text-success-foreground' : 'text-muted-foreground',
      )}
    >
      {`${doneCount}/${todos.length}`}
    </span>
  );

  if (compact) {
    return (
      <ThreadDetailsSection
        headingId="conversation-details-tasks"
        title={title}
        showHeading={false}
        data-thread-details-compact-rows=""
      >
        <div className="flex h-6 min-w-0 items-center gap-2 px-2.5 text-xs">
          <span className="shrink-0 text-muted-foreground">{title}</span>
          <span className="min-w-0 flex-1 truncate text-foreground/80">{currentStepText}</span>
          {countNode}
        </div>
      </ThreadDetailsSection>
    );
  }

  const visibleSteps = expanded ? todos : currentStep ? [currentStep] : [];

  return (
    <ThreadDetailsSection
      headingId="conversation-details-tasks"
      title={title}
      actions={
        <ThreadDetailsControl
          part="meta"
          aria-expanded={expanded}
          aria-label={`${title} ${doneCount}/${todos.length}`}
          onClick={handleToggle}
        >
          {countNode}
          <ChevronDown
            aria-hidden
            className={cn('size-3 shrink-0 transition-transform', !expanded && '-rotate-90')}
          />
        </ThreadDetailsControl>
      }
    >
      <ul data-thread-details-task-list="" className="m-0 flex list-none flex-col p-0 text-xs">
        {!expanded && !currentStep ? (
          <li className="px-2.5 py-1 text-muted-foreground dark:text-muted-foreground/80">
            {allDoneLabel}
          </li>
        ) : null}
        {visibleSteps.map((step, index) => (
          <li
            key={`${index}:${step.content}`}
            className="flex min-w-0 items-start gap-2 px-2.5 py-1"
          >
            <span
              aria-hidden
              className={cn(
                'flex h-4 shrink-0 items-center [&>svg]:size-3.5',
                step.status === 'completed'
                  ? 'text-success'
                  : step.status === 'in_progress'
                    ? 'text-primary'
                    : 'text-muted-foreground/40',
              )}
            >
              {step.status === 'completed' ? (
                <Check />
              ) : step.status === 'in_progress' ? (
                <CircleDot />
              ) : (
                <Circle />
              )}
            </span>
            <span
              className={cn(
                'min-w-0 flex-1 wrap-anywhere',
                step.status === 'in_progress'
                  ? 'text-foreground/90'
                  : step.status === 'completed'
                    ? 'text-muted-foreground dark:text-muted-foreground/80'
                    : 'text-muted-foreground',
              )}
            >
              <span className="sr-only">{`${resolveTodoStatusLabel(step.status)}: `}</span>
              {step.status === 'in_progress' && step.activeForm ? step.activeForm : step.content}
            </span>
          </li>
        ))}
      </ul>
    </ThreadDetailsSection>
  );
});
