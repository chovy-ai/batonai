import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronDown, ChevronRight, Copy, ExternalLink, Info } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { DiffCardBody } from './diff-card-body';
import {
  type DiffFileCardLabels,
  type DiffFileEntryView,
  type DiffViewMode,
  parseUnifiedDiff,
  resolveDiffKindBadge,
  splitDiffPath,
} from './parse-unified-diff';

export type { DiffFileCardLabels, DiffFileEntryView, DiffViewMode };

export interface DiffFileCardProps {
  readonly entry: DiffFileEntryView;
  readonly mode: DiffViewMode;
  readonly wordWrap: boolean;
  readonly ignoreWhitespace?: boolean;
  readonly collapsed: boolean;
  readonly labels: DiffFileCardLabels;
  readonly onToggleCollapsed: (id: string) => void;
  readonly onCopyPath?: (path: string) => void;
  readonly onOpenFile?: (path: string) => void;
  readonly onRetry?: (id: string) => void;
}

export const DiffFileCard = memo(function DiffFileCard({
  entry,
  mode,
  wordWrap,
  ignoreWhitespace = false,
  collapsed,
  labels,
  onToggleCollapsed,
  onCopyPath,
  onOpenFile,
  onRetry,
}: DiffFileCardProps) {
  const [copied, setCopied] = useState(false);
  const parsed = useMemo(
    () => parseUnifiedDiff(entry.diff ?? '', ignoreWhitespace),
    [entry.diff, ignoreWhitespace],
  );
  const badge = resolveDiffKindBadge(entry.kind);
  const pathParts = useMemo(() => splitDiffPath(entry.path), [entry.path]);
  const Chevron = collapsed ? ChevronRight : ChevronDown;

  const handleToggle = usePersistCallback(() => onToggleCollapsed(entry.id));
  const handleCopy = usePersistCallback(() => {
    onCopyPath?.(entry.path);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  });
  const handleOpen = usePersistCallback(() => onOpenFile?.(entry.path));
  const handleRetry = usePersistCallback(() => onRetry?.(entry.id));

  return (
    <section
      data-slot="diff-file-card"
      data-diff-path={entry.path}
      className="overflow-hidden rounded-lg border border-border/70 bg-background"
    >
      <div className="sticky top-0 z-10 flex h-8 min-h-8 items-center justify-between gap-2 border-b border-border/60 bg-background px-2 text-xs transition-colors hover:bg-accent/30">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={handleToggle}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <Chevron className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
          <span
            aria-hidden="true"
            className={cn(
              'w-3.5 shrink-0 text-center font-mono text-2xs font-semibold',
              badge.textClass,
            )}
          >
            {badge.letter}
          </span>
          <span className="min-w-0 truncate font-sans text-xs">
            {entry.movePath ? (
              <span className="font-medium text-foreground">
                {`${entry.path} → ${entry.movePath}`}
              </span>
            ) : (
              <>
                {pathParts.dir ? (
                  <span className="text-muted-foreground">{pathParts.dir}</span>
                ) : null}
                <span className="font-medium text-foreground">{pathParts.name}</span>
              </>
            )}
          </span>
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
          {entry.truncated ? (
            <SharedTooltipTrigger
              label={labels.partialDiffHint ?? 'Partial diff preview'}
              side="bottom"
            >
              <span className="inline-flex size-5 items-center justify-center text-muted-foreground">
                <Info className="size-3" aria-hidden />
              </span>
            </SharedTooltipTrigger>
          ) : null}
          {onCopyPath ? (
            <SharedTooltipTrigger
              label={copied ? labels.copiedPath : labels.copyPath}
              side="bottom"
            >
              <Button
                variant="ghost-muted"
                size="icon-micro"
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
                variant="ghost-muted"
                size="icon-micro"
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
        <DiffCardBody
          entry={entry}
          parsed={parsed}
          mode={mode}
          wordWrap={wordWrap}
          labels={labels}
          onRetry={onRetry ? handleRetry : undefined}
        />
      ) : null}
    </section>
  );
});
