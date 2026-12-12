import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowUpRight, Bot } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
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

  return (
    <div
      data-slot="subagent-row"
      className={cn(
        'flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-xs',
        highlighted && 'ring-2 ring-ring',
      )}
    >
      {status === 'in_progress' ? (
        <Spinner className="size-3.5 shrink-0 text-primary" />
      ) : (
        <Bot className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <span className="min-w-0 flex-1 truncate font-medium text-foreground">{title}</span>
      {provider ? (
        <Badge variant="outline" size="sm">
          {provider}
        </Badge>
      ) : null}
      {onInspect ? (
        <Button variant="ghost" size="xs" onClick={handleInspect}>
          <span>{inspectLabel}</span>
          <ArrowUpRight className="size-3" aria-hidden />
        </Button>
      ) : null}
    </div>
  );
});
