import { memo } from 'react';
import { Check, Code2, Copy, Eye, Play, WrapText } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface MarkdownCodeBlockToolbarProps {
  readonly displayLang: string;
  readonly showMarkdownToggle: boolean;
  readonly showShellRun: boolean;
  readonly previewOpen: boolean;
  readonly wrapped: boolean;
  readonly copied: boolean;
  readonly previewLabel: string;
  readonly sourceLabel: string;
  readonly runLabel: string;
  readonly wrapLabel: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly onTogglePreview: () => void;
  readonly onRun: () => void;
  readonly onToggleWrap: () => void;
  readonly onCopy: () => void;
}

export const MarkdownCodeBlockToolbar = memo(function MarkdownCodeBlockToolbar({
  displayLang,
  showMarkdownToggle,
  showShellRun,
  previewOpen,
  wrapped,
  copied,
  previewLabel,
  sourceLabel,
  runLabel,
  wrapLabel,
  copyLabel,
  copiedLabel,
  onTogglePreview,
  onRun,
  onToggleWrap,
  onCopy,
}: MarkdownCodeBlockToolbarProps) {
  const toggleLabel = previewOpen ? sourceLabel : previewLabel;
  const activeCopyLabel = copied ? copiedLabel : copyLabel;

  return (
    <div role="toolbar" aria-label={displayLang} className="flex shrink-0 items-center gap-0.5">
      {showMarkdownToggle ? (
        <SharedTooltipTrigger label={toggleLabel}>
          <Button
            variant={previewOpen ? 'secondary' : 'ghost-muted'}
            size="icon-xs"
            aria-label={toggleLabel}
            aria-pressed={previewOpen}
            onClick={onTogglePreview}
          >
            {previewOpen ? <Code2 className="size-3" /> : <Eye className="size-3" />}
          </Button>
        </SharedTooltipTrigger>
      ) : null}

      {showShellRun ? (
        <SharedTooltipTrigger label={runLabel}>
          <Button variant="ghost-muted" size="icon-xs" aria-label={runLabel} onClick={onRun}>
            <Play className="size-3" />
          </Button>
        </SharedTooltipTrigger>
      ) : null}

      {!previewOpen ? (
        <SharedTooltipTrigger label={wrapLabel}>
          <Button
            variant={wrapped ? 'secondary' : 'ghost-muted'}
            size="icon-xs"
            aria-label={wrapLabel}
            aria-pressed={wrapped}
            onClick={onToggleWrap}
          >
            <WrapText className="size-3" />
          </Button>
        </SharedTooltipTrigger>
      ) : null}

      <SharedTooltipTrigger label={activeCopyLabel}>
        <Button variant="ghost-muted" size="icon-xs" aria-label={activeCopyLabel} onClick={onCopy}>
          {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
});
