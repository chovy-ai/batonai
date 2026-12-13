import { memo } from 'react';
import { cn } from '../../lib/cn';
import { resolveSubagentStatusMeta, type SubagentRowStatus } from './subagent-visuals';

export interface SubagentTooltipContentProps {
  readonly title: string;
  readonly label: string;
  readonly status?: SubagentRowStatus;
  readonly provider?: string;
  readonly rounds?: number;
  readonly detail?: string;
}

function resolveTooltipStatusToneClass(status?: SubagentRowStatus): string {
  if (!status) {
    return 'text-muted-foreground';
  }
  const meta = resolveSubagentStatusMeta(status);
  if (meta.running || meta.waiting) {
    return 'text-info';
  }
  if (meta.failed) {
    return 'text-error';
  }
  if (status === 'completed') {
    return 'text-success';
  }
  return 'text-muted-foreground';
}

export const SubagentTooltipContent = memo(function SubagentTooltipContent({
  title,
  label,
  status,
  provider,
  rounds,
  detail,
}: SubagentTooltipContentProps) {
  const hasRounds = rounds !== undefined && rounds > 0;
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium text-foreground">{title}</span>
        <span className={cn('shrink-0 text-2xs', resolveTooltipStatusToneClass(status))}>
          {label}
        </span>
      </div>
      {provider || hasRounds ? (
        <div className="flex items-center gap-2 text-2xs text-muted-foreground">
          {provider ? <span className="font-mono">{provider}</span> : null}
          {hasRounds ? <span className="tabular-nums">{`${rounds} rounds`}</span> : null}
        </div>
      ) : null}
      {detail ? (
        <p className="line-clamp-4 whitespace-pre-wrap wrap-anywhere text-2xs leading-relaxed text-muted-foreground">
          {detail}
        </p>
      ) : null}
    </div>
  );
});
