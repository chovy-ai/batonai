import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  FlaskConicalOff,
  FolderTree,
  Rows3,
  WrapText,
} from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';

export interface CodeReviewToolbarLabels {
  readonly toggleTree: string;
  readonly unified: string;
  readonly split: string;
  readonly wrapLines: string;
  readonly expandAll: string;
  readonly collapseAll: string;
  readonly hideTests: string;
  readonly viewedProgress: string;
  readonly pendingComments?: string;
}

export interface CodeReviewToolbarProps {
  readonly diffStyle: 'unified' | 'split';
  readonly wrapLines: boolean;
  readonly hideTestFiles: boolean;
  readonly showFileTree: boolean;
  readonly allCollapsed: boolean;
  readonly pendingCommentCount: number;
  readonly labels: CodeReviewToolbarLabels;
  readonly onDiffStyleChange: (style: 'unified' | 'split') => void;
  readonly onToggleWrap: () => void;
  readonly onToggleExpandAll: () => void;
  readonly onToggleHideTests: () => void;
  readonly onToggleFileTree: () => void;
}

export const CodeReviewToolbar = memo(function CodeReviewToolbar({
  diffStyle,
  wrapLines,
  hideTestFiles,
  showFileTree,
  allCollapsed,
  pendingCommentCount,
  labels,
  onDiffStyleChange,
  onToggleWrap,
  onToggleExpandAll,
  onToggleHideTests,
  onToggleFileTree,
}: CodeReviewToolbarProps) {
  const handleUnified = usePersistCallback(() => onDiffStyleChange('unified'));
  const handleSplit = usePersistCallback(() => onDiffStyleChange('split'));

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-background px-3 py-1.5">
      <Button
        size="xs"
        variant={showFileTree ? 'secondary' : 'ghost'}
        aria-pressed={showFileTree}
        aria-label={labels.toggleTree}
        onClick={onToggleFileTree}
      >
        <FolderTree aria-hidden className="size-3.5" />
      </Button>
      <div className="flex items-center rounded-md border border-border p-0.5">
        <Button
          size="xs"
          variant={diffStyle === 'unified' ? 'secondary' : 'ghost'}
          onClick={handleUnified}
          className="h-6 px-2"
        >
          <Rows3 aria-hidden className="size-3" />
          <span>{labels.unified}</span>
        </Button>
        <Button
          size="xs"
          variant={diffStyle === 'split' ? 'secondary' : 'ghost'}
          onClick={handleSplit}
          className="h-6 px-2"
        >
          <Columns2 aria-hidden className="size-3" />
          <span>{labels.split}</span>
        </Button>
      </div>
      <Button
        size="xs"
        variant={wrapLines ? 'secondary' : 'ghost'}
        aria-pressed={wrapLines}
        onClick={onToggleWrap}
      >
        <WrapText aria-hidden className="size-3.5" />
        <span>{labels.wrapLines}</span>
      </Button>
      <Button
        size="xs"
        variant={hideTestFiles ? 'secondary' : 'ghost'}
        aria-pressed={hideTestFiles}
        onClick={onToggleHideTests}
      >
        <FlaskConicalOff aria-hidden className="size-3.5" />
        <span>{labels.hideTests}</span>
      </Button>
      <Button size="xs" variant="ghost" onClick={onToggleExpandAll}>
        {allCollapsed ? (
          <ChevronsUpDown aria-hidden className="size-3.5" />
        ) : (
          <ChevronsDownUp aria-hidden className="size-3.5" />
        )}
        <span>{allCollapsed ? labels.expandAll : labels.collapseAll}</span>
      </Button>
      <div className="ms-auto flex items-center gap-2 text-xs text-muted-foreground">
        {pendingCommentCount > 0 && labels.pendingComments ? (
          <Badge size="sm" variant="info">
            {labels.pendingComments}
          </Badge>
        ) : null}
        <span className="tabular-nums">{labels.viewedProgress}</span>
      </div>
    </div>
  );
});
