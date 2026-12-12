import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronDown, Circle, CircleDot } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import type { ParsedTodoItem } from '../work-activity/todo-write-parser';
import { ThreadDetailsSection } from './thread-details-section';

export interface DetailsTasksSectionProps {
  readonly todos: readonly ParsedTodoItem[];
  readonly title: string;
  readonly allDoneLabel: string;
}

export const DetailsTasksSection = memo(function DetailsTasksSection({
  todos,
  title,
  allDoneLabel,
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
  const visibleSteps = expanded ? todos : currentStep ? [currentStep] : [];

  return (
    <ThreadDetailsSection
      headingId="conversation-details-tasks"
      title={title}
      actions={
        <Button
          variant="ghost"
          size="xs"
          aria-expanded={expanded}
          aria-label={`${title} ${doneCount}/${todos.length}`}
          onClick={handleToggle}
          className="h-6 gap-1 px-1.5"
        >
          <span
            className={cn(
              'text-2xs font-medium tabular-nums',
              doneCount === todos.length ? 'text-success-foreground' : 'text-muted-foreground',
            )}
          >
            {`${doneCount}/${todos.length}`}
          </span>
          <ChevronDown
            aria-hidden
            className={cn('size-3 shrink-0 transition-transform', !expanded && '-rotate-90')}
          />
        </Button>
      }
    >
      <ul data-thread-details-task-list="" className="m-0 flex list-none flex-col p-0 text-xs">
        {!expanded && !currentStep ? (
          <li className="px-2.5 py-1 text-muted-foreground/70">{allDoneLabel}</li>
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
                    : 'text-muted-foreground/45',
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
                step.status === 'completed'
                  ? 'text-muted-foreground/65 line-through'
                  : step.status === 'in_progress'
                    ? 'text-foreground/90'
                    : 'text-muted-foreground',
              )}
            >
              {step.status === 'in_progress' && step.activeForm ? step.activeForm : step.content}
            </span>
          </li>
        ))}
      </ul>
    </ThreadDetailsSection>
  );
});
