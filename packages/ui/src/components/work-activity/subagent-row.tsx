import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowUpRight, Bot } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';

export interface SubagentRowProps {
  readonly id: string;
  readonly title: string;
  readonly provider?: string;
  readonly status: 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
  readonly inspectLabel: string;
  readonly highlighted?: boolean;
  readonly onInspect?: (id: string) => void;
}

export const SubagentRow = memo(function SubagentRow({
  id,
  title,
  provider,
  status,
  inspectLabel,
  highlighted = false,
  onInspect,
}: SubagentRowProps) {
  const handleInspect = usePersistCallback(() => {
    onInspect?.(id);
  });

  const isRunning = status === 'in_progress';

  return (
    <div
      data-slot="subagent-row"
      className={cn(
        'group/subagent flex min-h-7 items-center gap-1.5 rounded-md px-0.5 py-0.5 text-sm leading-relaxed transition-colors hover:bg-accent/40',
        highlighted && 'bg-accent/50 ring-1 ring-ring',
      )}
    >
      <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
        {isRunning ? (
          <Spinner className="size-3.5 text-info" />
        ) : (
          <Bot className="size-3.5 text-icon-muted" />
        )}
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 truncate text-secondary-label group-hover/subagent:text-foreground',
          isRunning && 'live-tool-shine',
        )}
      >
        {title}
      </span>
      {provider ? (
        <span className="shrink-0 font-mono text-2xs text-muted-foreground">{provider}</span>
      ) : null}
      {onInspect ? (
        <Button
          variant="ghost-muted"
          size="xs"
          onClick={handleInspect}
          className="h-6 gap-1 px-1.5 text-xs"
        >
          <span>{inspectLabel}</span>
          <ArrowUpRight className="size-3" aria-hidden />
        </Button>
      ) : null}
    </div>
  );
});
