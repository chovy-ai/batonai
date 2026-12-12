import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, SharedTooltipTrigger, Spinner } from '@batonai/ui/components';
import { Check, ChevronDown, ChevronRight, Copy, ExternalLink } from '@batonai/ui/icons';
import { memo, useMemo, useState } from 'react';
import { conversationMessages } from './conversation-i18n';
import { WorkspaceDiffHunk } from './workspace-diff-hunk';
import { parseSessionUnifiedDiff } from './workspace-diff-parser';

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
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="flex h-8 items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-2 text-xs">
        <Button
          variant="ghost"
          size="xs"
          onClick={handleToggle}
          className="h-6 min-w-0 flex-1 justify-start gap-1.5 px-1"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <ChevronDown className="size-3.5 shrink-0" aria-hidden />
          )}
          <span className="min-w-0 truncate font-mono font-medium text-foreground">
            {file.movePath ? `${file.path} → ${file.movePath}` : file.path}
          </span>
          <Badge variant="outline" size="sm">
            {file.kind}
          </Badge>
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
              variant="ghost"
              size="icon-xs"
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
                variant="ghost"
                size="icon-xs"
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
          <div className="flex items-center gap-2 px-3 py-4 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            <span>{t('diffLoading')}</span>
          </div>
        ) : parsed.hunks.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">{t('diffEmptyContent')}</p>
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
