import { cn, usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, SharedTooltipTrigger, Skeleton } from '@batonai/ui/components';
import { Check, ChevronDown, ChevronRight, Copy, ExternalLink } from '@batonai/ui/icons';
import { memo, useMemo, useState } from 'react';
import { conversationMessages } from './conversation-i18n';
import { WorkspaceDiffHunk } from './workspace-diff-hunk';
import {
  parseSessionUnifiedDiff,
  resolveSessionDiffKind,
  splitSessionDiffPath,
} from './workspace-diff-parser';

export interface SessionDiffFileRecord {
  readonly id: string;
  readonly path: string;
  readonly kind: 'add' | 'delete' | 'update' | 'move';
  readonly movePath?: string;
  readonly seq: number;
  readonly index: number;
  readonly hasDiff: boolean;
  readonly diff?: string;
  readonly loading?: boolean;
}

export interface WorkspaceDiffCardProps {
  readonly file: SessionDiffFileRecord;
  readonly mode: 'unified' | 'split';
  readonly wordWrap: boolean;
  readonly collapsed: boolean;
  readonly onToggle: (id: string) => void;
  readonly onOpenFile?: (path: string) => void;
}

export const WorkspaceDiffCard = memo(function WorkspaceDiffCard({
  file,
  mode,
  wordWrap,
  collapsed,
  onToggle,
  onOpenFile,
}: WorkspaceDiffCardProps) {
  const t = useTranslator(conversationMessages);
  const [copied, setCopied] = useState(false);
  const parsed = useMemo(() => parseSessionUnifiedDiff(file.diff ?? ''), [file.diff]);
  const badge = resolveSessionDiffKind(file.kind);
  const pathParts = useMemo(() => splitSessionDiffPath(file.path), [file.path]);

  const handleToggle = usePersistCallback(() => onToggle(file.id));
  const handleCopy = usePersistCallback(() => {
    void navigator.clipboard?.writeText(file.path);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  });
  const handleOpenFile = usePersistCallback(() => onOpenFile?.(file.path));

  return (
    <section
      data-slot="session-diff-card"
      className="overflow-hidden rounded-lg border border-border/70 bg-background"
    >
      <div className="sticky top-0 z-10 flex h-8 min-h-8 items-center justify-between gap-2 border-b border-border/60 bg-background px-2 text-xs transition-colors hover:bg-accent/30">
        <Button
          variant="ghost"
          size="xs"
          aria-expanded={!collapsed}
          onClick={handleToggle}
          className="h-6 min-w-0 flex-1 justify-start gap-1.5 px-1"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
          ) : (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
          )}
          <span
            className={cn(
              'w-3.5 shrink-0 text-center font-mono text-2xs font-semibold',
              badge.textClass,
            )}
          >
            {badge.letter}
          </span>
          <span className="min-w-0 truncate text-left font-sans">
            {file.movePath ? (
              <span className="font-medium text-foreground">
                {`${file.path} → ${file.movePath}`}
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
        </Button>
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
          <SharedTooltipTrigger
            label={copied ? t('fileCopiedPath') : t('fileCopyPath')}
            side="bottom"
          >
            <Button
              variant="ghost-muted"
              size="icon-micro"
              aria-label={t('fileCopyPath')}
              onClick={handleCopy}
            >
              {copied ? (
                <Check className="size-3 text-success-foreground" aria-hidden />
              ) : (
                <Copy className="size-3" aria-hidden />
              )}
            </Button>
          </SharedTooltipTrigger>
          {onOpenFile ? (
            <SharedTooltipTrigger label={t('diffOpenFile')} side="bottom">
              <Button
                variant="ghost-muted"
                size="icon-micro"
                aria-label={t('diffOpenFile')}
                onClick={handleOpenFile}
              >
                <ExternalLink className="size-3" aria-hidden />
              </Button>
            </SharedTooltipTrigger>
          ) : null}
        </div>
      </div>

      {!collapsed ? (
        file.loading ? (
          <div
            role="status"
            aria-label={t('diffLoading')}
            className="space-y-2 bg-background px-3 py-3"
          >
            <Skeleton shape="pill" className="h-2.5 w-3/5" />
            <Skeleton shape="pill" className="h-2.5 w-4/5" />
            <Skeleton shape="pill" className="h-2.5 w-2/5" />
          </div>
        ) : parsed.hunks.length === 0 ? (
          <p className="bg-background px-3 py-3 text-xs text-muted-foreground">
            {t('diffEmptyContent')}
          </p>
        ) : (
          <WorkspaceDiffHunk
            fileId={file.id}
            hunks={parsed.hunks}
            mode={mode}
            wordWrap={wordWrap}
          />
        )
      ) : null}
    </section>
  );
});
