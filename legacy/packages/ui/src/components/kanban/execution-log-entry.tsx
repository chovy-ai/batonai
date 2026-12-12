import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface ExecutionLogEntryProps {
  readonly icon: ReactNode;
  readonly title: string;
  readonly meta: ReactNode;
  readonly trailing?: ReactNode;
  readonly selected?: boolean;
  readonly onSelect?: () => void;
}

export const ExecutionLogEntry = memo(function ExecutionLogEntry({
  icon,
  title,
  meta,
  trailing,
  selected = false,
  onSelect,
}: ExecutionLogEntryProps) {
  return (
    <div
      data-slot="execution-log-entry"
      className={cn('grid rounded-lg bg-card', selected ? 'ring-shadow-control' : 'ring-shadow')}
    >
      <Button size="execution-row" variant="ghost" onClick={onSelect} aria-pressed={selected}>
        <span className="flex w-full min-w-0 items-start gap-1.5 text-left">
          <span className="mt-[4.5px] flex size-3.5 shrink-0 items-center justify-center [&_svg]:size-3.5 [&_svg]:stroke-[1.9]">
            {icon}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex translate-y-0.5 items-center justify-between gap-2 text-task-property leading-4.5 font-medium">
              <span className={cn('truncate', !selected && 'text-subtle-foreground')}>{title}</span>
              <span className="font-mono text-task-chip">{trailing}</span>
            </span>
            <span className="truncate text-task-chip leading-3.75 font-normal text-muted-foreground">
              {meta}
            </span>
          </span>
        </span>
      </Button>
    </div>
  );
});
