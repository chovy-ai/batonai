import { memo } from 'react';
import { Bot, File, FileDiff, Folder, Gauge, RefreshCw } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Separator } from '../separator/separator';

export interface DetailsResourceItem {
  readonly id: string;
  readonly kind: 'file' | 'change';
  readonly label: string;
  readonly badge?: string;
}

export interface DetailsUsageSummary {
  readonly usedTokens: number;
  readonly limitTokens?: number;
  readonly windows: readonly {
    readonly id: string;
    readonly label: string;
    readonly usedPercent: number;
  }[];
}

export interface ConversationDetailsPanelLabels {
  readonly title: string;
  readonly workingDirectory: string;
  readonly subtasks: string;
  readonly openSubtasks: string;
  readonly usage: string;
  readonly refreshUsage: string;
  readonly resources: string;
  readonly noResources: string;
}

export interface ConversationDetailsPanelProps {
  readonly cwd: string;
  readonly subtaskCount: number;
  readonly waitingSubtaskCount: number;
  readonly usage?: DetailsUsageSummary;
  readonly resources: readonly DetailsResourceItem[];
  readonly labels: ConversationDetailsPanelLabels;
  readonly onOpenSubtasks: () => void;
  readonly onRefreshUsage: () => void;
}

function formatTokenCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }
  return String(count);
}

export const ConversationDetailsPanel = memo(function ConversationDetailsPanel({
  cwd,
  subtaskCount,
  waitingSubtaskCount,
  usage,
  resources,
  labels,
  onOpenSubtasks,
  onRefreshUsage,
}: ConversationDetailsPanelProps) {
  const contextPercent =
    usage?.limitTokens && usage.limitTokens > 0
      ? Math.min(100, Math.round((usage.usedTokens / usage.limitTokens) * 100))
      : undefined;

  return (
    <aside
      data-slot="conversation-details-panel"
      className="flex h-full w-[17.5rem] shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-card/40 p-3 text-xs"
    >
      <div className="font-medium text-foreground">{labels.title}</div>

      <section className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
          <Folder className="size-3" aria-hidden />
          <span>{labels.workingDirectory}</span>
        </div>
        <div className="break-all rounded-lg border border-border/70 bg-background px-2 py-1.5 font-mono text-2xs text-foreground">
          {cwd || '—'}
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
            <Bot className="size-3" aria-hidden />
            <span>{labels.subtasks}</span>
          </span>
          <div className="flex items-center gap-1">
            <Badge variant="secondary" size="sm">
              {subtaskCount}
            </Badge>
            {waitingSubtaskCount > 0 ? (
              <Badge variant="warning" size="sm">
                {waitingSubtaskCount}
              </Badge>
            ) : null}
          </div>
        </div>
        <Button variant="outline" size="xs" onClick={onOpenSubtasks}>
          {labels.openSubtasks}
        </Button>
      </section>

      <Separator />

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
            <Gauge className="size-3" aria-hidden />
            <span>{labels.usage}</span>
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={labels.refreshUsage}
            onClick={onRefreshUsage}
          >
            <RefreshCw className="size-3" />
          </Button>
        </div>

        {usage ? (
          <div className="flex flex-col gap-2">
            {contextPercent !== undefined ? (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-2xs text-muted-foreground">
                  <span>{formatTokenCount(usage.usedTokens)}</span>
                  <span>{`${contextPercent}%`}</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={contextPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${contextPercent}%` }}
                  />
                </div>
              </div>
            ) : null}
            {usage.windows.map((win) => (
              <div key={win.id} className="flex items-center justify-between text-2xs">
                <span className="truncate text-muted-foreground">{win.label}</span>
                <span className="tabular-nums text-foreground">{`${Math.round(win.usedPercent)}%`}</span>
              </div>
            ))}
          </div>
        ) : (
          <span className="text-2xs text-muted-foreground">—</span>
        )}
      </section>

      <Separator />

      <section className="flex flex-col gap-1.5">
        <span className="text-2xs font-medium text-muted-foreground">{labels.resources}</span>
        {resources.length === 0 ? (
          <span className="text-2xs text-muted-foreground">{labels.noResources}</span>
        ) : (
          <div className="flex flex-col gap-1">
            {resources.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background px-2 py-1"
              >
                {item.kind === 'change' ? (
                  <FileDiff className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                ) : (
                  <File className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <span className="min-w-0 flex-1 truncate font-mono text-2xs">{item.label}</span>
                {item.badge ? (
                  <Badge variant="outline" size="sm">
                    {item.badge}
                  </Badge>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </aside>
  );
});
