import { memo } from 'react';
import { Info, TriangleAlert } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface CodeReviewToolbarMetaProps {
  readonly fileCount: number;
  readonly hiddenTestFileCount: number;
  readonly diffTruncated: boolean;
  readonly fileCountLabel?: string;
  readonly hiddenTestFilesLabel?: string;
  readonly viewedProgressLabel: string;
  readonly viewedLocalHint?: string;
  readonly diffTruncatedWarning?: string;
  readonly onShowTestFiles: () => void;
}

export const CodeReviewToolbarMeta = memo(function CodeReviewToolbarMeta({
  fileCount,
  hiddenTestFileCount,
  diffTruncated,
  fileCountLabel,
  hiddenTestFilesLabel,
  viewedProgressLabel,
  viewedLocalHint,
  diffTruncatedWarning,
  onShowTestFiles,
}: CodeReviewToolbarMetaProps) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-clip">
      {fileCountLabel ? <span className="shrink-0 tabular-nums">{fileCountLabel}</span> : null}
      {hiddenTestFileCount > 0 && hiddenTestFilesLabel && fileCount > 0 ? (
        <span className="hidden items-center gap-1.5 @2xl:flex">
          <span aria-hidden className="text-muted-foreground/50">
            ·
          </span>
          <Button type="button" size="xs" variant="link" onClick={onShowTestFiles}>
            {hiddenTestFilesLabel}
          </Button>
        </span>
      ) : null}
      {fileCount > 0 ? (
        <span className="flex min-w-0 items-center gap-1 tabular-nums">
          {fileCountLabel ? (
            <span aria-hidden className="text-muted-foreground/50">
              ·
            </span>
          ) : null}
          <span className="truncate">{viewedProgressLabel}</span>
          {viewedLocalHint ? (
            <SharedTooltipTrigger label={viewedLocalHint} side="bottom">
              <span className="flex shrink-0 items-center">
                <Info aria-label={viewedLocalHint} className="size-3.5 text-muted-foreground" />
              </span>
            </SharedTooltipTrigger>
          ) : null}
        </span>
      ) : null}
      {diffTruncated && diffTruncatedWarning ? (
        <span className="flex shrink-0 items-center gap-1.5">
          <span aria-hidden className="text-muted-foreground/50">
            ·
          </span>
          <SharedTooltipTrigger label={diffTruncatedWarning} side="bottom">
            <span className="flex shrink-0 items-center">
              <TriangleAlert
                aria-label={diffTruncatedWarning}
                className="size-3.5 text-warning-foreground"
              />
            </span>
          </SharedTooltipTrigger>
        </span>
      ) : null}
    </div>
  );
});
