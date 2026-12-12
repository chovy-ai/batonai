import { memo } from 'react';

export interface SubagentTooltipContentProps {
  readonly title: string;
  readonly label: string;
  readonly provider?: string;
  readonly rounds?: number;
  readonly detail?: string;
}

export const SubagentTooltipContent = memo(function SubagentTooltipContent({
  title,
  label,
  provider,
  rounds,
  detail,
}: SubagentTooltipContentProps) {
  const hasRounds = rounds !== undefined && rounds > 0;
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium text-foreground">{title}</span>
        <span className="shrink-0 text-2xs text-muted-foreground">{label}</span>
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
