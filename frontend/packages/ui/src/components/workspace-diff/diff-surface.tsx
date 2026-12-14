import { memo, type ReactNode } from 'react';
import { FileDiff } from '../../icons';
import { Button } from '../button/button';
import { InlineButton } from '../button/inline-button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyMedia } from '../empty/empty-media';
import { EmptyTitle } from '../empty/empty-title';
import { Skeleton } from '../skeleton/skeleton';
import { DiffFileCard } from './diff-file-card';
import { DiffFileTreePane } from './diff-file-tree-pane';
import { DiffSurfaceHeader } from './diff-surface-header';
import type { DiffSurfaceLabels, DiffSurfaceProps } from './parse-unified-diff';
import { useDiffSurfaceState } from './use-diff-surface-state';

export type { DiffSurfaceLabels, DiffSurfaceProps };

function renderSurfaceBody(
  props: Pick<
    DiffSurfaceProps,
    'files' | 'loading' | 'error' | 'labels' | 'onRetry' | 'onCopyPath' | 'onOpenFile'
  >,
  state: ReturnType<typeof useDiffSurfaceState>,
): ReactNode {
  const { files, loading, error, labels, onRetry, onCopyPath, onOpenFile } = props;
  if (loading && files.length === 0) {
    return (
      <div role="status" aria-label={labels.loadingDiff} className="flex-1 space-y-3 p-3">
        <Skeleton shape="pill" className="h-3.5 w-1/2" />
        <Skeleton shape="pill" className="h-2.5 w-3/4" />
        <Skeleton shape="pill" className="h-2.5 w-2/3" />
        <Skeleton shape="pill" className="h-3.5 w-2/5" />
      </div>
    );
  }
  if (error && files.length === 0) {
    return (
      <div
        role="alert"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-xs leading-relaxed"
      >
        <p className="text-destructive-foreground">{error}</p>
        {onRetry ? (
          <Button variant="outline" size="xs" onClick={onRetry}>
            {labels.retry ?? 'Retry'}
          </Button>
        ) : null}
      </div>
    );
  }
  if (files.length === 0) {
    return (
      <Empty className="min-h-0 flex-1 overflow-y-auto p-6">
        <EmptyMedia variant="icon">
          <FileDiff className="size-4.5 text-muted-foreground" aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{labels.emptyTitle}</EmptyTitle>
        <EmptyDescription>{labels.emptyDescription}</EmptyDescription>
      </Empty>
    );
  }
  if (state.visibleFiles.length === 0 && state.testFileCount > 0) {
    return (
      <div className="flex flex-1 flex-wrap items-center justify-center gap-2 px-3 py-6 text-xs text-muted-foreground">
        <span>{labels.hiddenTestsNotice ?? `${state.testFileCount} test file(s) hidden`}</span>
        <InlineButton onClick={state.showTestFiles}>
          {labels.showTests ?? 'Show test files'}
        </InlineButton>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-3">
        <div className="flex flex-col gap-2.5">
          {state.visibleFiles.map((file) => (
            <DiffFileCard
              key={file.id}
              entry={file}
              mode={state.mode}
              wordWrap={state.wordWrap}
              ignoreWhitespace={state.ignoreWhitespace}
              collapsed={Boolean(state.collapsedIds[file.id])}
              labels={labels}
              onToggleCollapsed={state.handleToggleCard}
              onCopyPath={onCopyPath}
              onOpenFile={onOpenFile}
            />
          ))}
        </div>
      </div>
      {state.treeOpen ? (
        <DiffFileTreePane
          files={state.visibleFiles}
          selectedId={state.selectedId}
          headerLabel={labels.filesHeader ?? 'Files'}
          expandAllLabel={labels.expandFolders ?? labels.expandAll}
          collapseAllLabel={labels.collapseFolders ?? labels.collapseAll}
          onSelectFile={state.selectFile}
        />
      ) : null}
    </div>
  );
}

export const DiffSurface = memo(function DiffSurface({
  files,
  loading = false,
  error,
  truncatedNotice,
  initialMode = 'unified',
  initialTreeOpen = false,
  initialWordWrap = false,
  initialIgnoreWhitespace = false,
  initialHideTestFiles = false,
  initialFilesCollapsed = false,
  labels,
  onRefresh,
  onRetry,
  onCopyPath,
  onOpenFile,
}: DiffSurfaceProps) {
  const state = useDiffSurfaceState(files, {
    initialMode,
    initialTreeOpen,
    initialWordWrap,
    initialIgnoreWhitespace,
    initialHideTestFiles,
    initialFilesCollapsed,
  });

  return (
    <div
      data-slot="diff-surface"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      <DiffSurfaceHeader
        fileCount={state.visibleFiles.length}
        testFileCount={state.testFileCount}
        additions={state.totals.additions}
        deletions={state.totals.deletions}
        loading={loading}
        modeValue={state.modeValue}
        wordWrap={state.wordWrap}
        ignoreWhitespace={state.ignoreWhitespace}
        hideTestFiles={state.hideTestFiles}
        treeOpen={state.treeOpen}
        allCollapsed={state.allCollapsed}
        labels={labels}
        onRefresh={onRefresh}
        onModeChange={state.handleModeChange}
        onWordWrapChange={state.setWordWrap}
        onIgnoreWhitespaceChange={state.setIgnoreWhitespace}
        onHideTestFilesChange={state.setHideTestFiles}
        onTreeOpenChange={state.setTreeOpen}
        onToggleCollapseAll={state.handleToggleCollapseAll}
      />

      {truncatedNotice ? (
        <p className="shrink-0 border-b border-border/60 bg-muted/40 px-3 py-1.5 text-2xs text-muted-foreground">
          {truncatedNotice}
        </p>
      ) : null}
      {error && files.length > 0 ? (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-error-surface px-3 py-2 text-xs text-destructive-foreground"
        >
          <span className="min-w-0 truncate">{error}</span>
          {onRetry ? (
            <Button variant="outline" size="xs" onClick={onRetry}>
              {labels.retry ?? 'Retry'}
            </Button>
          ) : null}
        </div>
      ) : null}

      {renderSurfaceBody({ files, loading, error, labels, onRetry, onCopyPath, onOpenFile }, state)}
    </div>
  );
});
