import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronDown, ChevronRight, Copy, ExternalLink } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { ScrollArea } from '../scroll-area/scroll-area';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import { DiffHunkRows } from './diff-hunk-rows';
import {
  type DiffFileCardLabels,
  type DiffFileEntryView,
  type DiffViewMode,
  parseUnifiedDiff,
} from './parse-unified-diff';

export type { DiffFileCardLabels, DiffFileEntryView, DiffViewMode };

export interface DiffFileCardProps {
  readonly entry: DiffFileEntryView;
  readonly mode: DiffViewMode;
  readonly wordWrap: boolean;
  readonly collapsed: boolean;
  readonly labels: DiffFileCardLabels;
  readonly onToggleCollapsed: (id: string) => void;
  readonly onCopyPath?: (path: string) => void;
  readonly onOpenFile?: (path: string) => void;
}

export const DiffFileCard = memo(function DiffFileCard({
  entry,
  mode,
  wordWrap,
  collapsed,
  labels,
  onToggleCollapsed,
  onCopyPath,
  onOpenFile,
}: DiffFileCardProps) {
  const [copied, setCopied] = useState(false);
  const parsed = useMemo(() => parseUnifiedDiff(entry.diff ?? ''), [entry.diff]);

  const handleToggle = usePersistCallback(() => onToggleCollapsed(entry.id));
  const handleCopy = usePersistCallback(() => {
    onCopyPath?.(entry.path);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  });
  const handleOpen = usePersistCallback(() => onOpenFile?.(entry.path));

  return (
    <section
      data-slot="diff-file-card"
      data-diff-path={entry.path}
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="flex h-8 items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-2 text-xs">
        <button
          type="button"
          onClick={handleToggle}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <span className="min-w-0 truncate font-mono font-medium text-foreground">
            {entry.movePath ? `${entry.path} → ${entry.movePath}` : entry.path}
          </span>
          <Badge variant="outline" size="sm">
            {entry.kind}
          </Badge>
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          {parsed.additions > 0 ? (
            <span className="font-mono text-2xs text-diff-addition-foreground tabular-nums">
              {`+${parsed.additions}`}
            </span>
          ) : null}
          {parsed.deletions > 0 ? (
            <span className="font-mono text-2xs text-diff-deletion-foreground tabular-nums">
              {`-${parsed.deletions}`}
            </span>
          ) : null}
          {onCopyPath ? (
            <SharedTooltipTrigger
              label={copied ? labels.copiedPath : labels.copyPath}
              side="bottom"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={labels.copyPath}
                onClick={handleCopy}
              >
                {copied ? (
                  <Check className="size-3 text-success-foreground" aria-hidden />
                ) : (
                  <Copy className="size-3" aria-hidden />
                )}
              </Button>
            </SharedTooltipTrigger>
          ) : null}
          {onOpenFile ? (
            <SharedTooltipTrigger label={labels.openFile} side="bottom">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={labels.openFile}
                onClick={handleOpen}
              >
                <ExternalLink className="size-3" aria-hidden />
              </Button>
            </SharedTooltipTrigger>
          ) : null}
        </div>
      </div>

      {!collapsed ? (
        entry.loading ? (
          <div className="flex items-center gap-2 px-3 py-4 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            <span>{labels.loadingDiff}</span>
          </div>
        ) : parsed.hunks.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">{labels.emptyDiff}</p>
        ) : (
          <ScrollArea
            radius="none"
            chainVerticalScroll
            viewportTabIndex={0}
            className="w-full max-w-full"
          >
            <DiffHunkRows fileId={entry.id} hunks={parsed.hunks} mode={mode} wordWrap={wordWrap} />
          </ScrollArea>
        )
      ) : null}
    </section>
  );
});
