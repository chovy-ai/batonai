import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  buildCodeReviewTreeEntries,
  type CodeReviewAnnotation,
  CodeReviewFileTree,
  CodeReviewFileViewedToggle,
  type CodeReviewLineClickEvent,
  type CodeReviewLineSide,
  CodeReviewToolbar,
  CodeReviewView,
  type CodeReviewViewHandle,
  DiffUnavailableState,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef, useState } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { PullRequestCodeAnnotation } from './pull-request-code-annotation';
import {
  buildCodeAnnotationsByPath,
  buildCodeToolbarLabels,
  type CodeLineAnchor,
  type CodeLineAnnotationPayload,
  prepareCodeReviewFiles,
  setPathPresence,
} from './pull-request-code-logic';
import { PullRequestComposer } from './pull-request-composer';
import { pullRequestMessages } from './pull-request-i18n';

export const PullRequestCodeTab = observer(function PullRequestCodeTab() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { activeDetail: detail, layout } = service.model;
  const viewerRef = useRef<CodeReviewViewHandle | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | undefined>(undefined);
  const [collapsedPaths, setCollapsedPaths] = useState<ReadonlySet<string>>(() => new Set());
  const [draftAnchor, setDraftAnchor] = useState<CodeLineAnchor | undefined>(undefined);

  const rawFiles = detail?.files ?? [];
  const { visibleFiles, renderableFiles, unavailableFiles } = useMemo(
    () => prepareCodeReviewFiles(rawFiles, layout.hideTestFiles),
    [layout.hideTestFiles, rawFiles],
  );
  const viewedSet = useMemo(() => new Set(detail?.viewedPaths ?? []), [detail?.viewedPaths]);
  const treeEntries = useMemo(
    () => buildCodeReviewTreeEntries(visibleFiles, viewedSet),
    [viewedSet, visibleFiles],
  );
  const annotationsByPath = useMemo(
    () => (detail ? buildCodeAnnotationsByPath(renderableFiles, detail, draftAnchor) : undefined),
    [detail, draftAnchor, renderableFiles],
  );

  const allCollapsed =
    renderableFiles.length > 0 && renderableFiles.every((file) => collapsedPaths.has(file.path));
  const pendingCount = detail?.pendingComments.length ?? 0;
  const toolbarLabels = useMemo(
    () => buildCodeToolbarLabels(t, detail?.viewedCount ?? 0, rawFiles.length, pendingCount),
    [detail?.viewedCount, pendingCount, rawFiles.length, t],
  );

  const handleDiffStyleChange = usePersistCallback((diffViewMode: 'unified' | 'split') =>
    service.updateLayout({ diffViewMode }),
  );
  const handleToggleWrap = usePersistCallback(() =>
    service.updateLayout({ diffWrapLines: !layout.diffWrapLines }),
  );
  const handleToggleHideTests = usePersistCallback(() =>
    service.updateLayout({ hideTestFiles: !layout.hideTestFiles }),
  );
  const handleToggleFileTree = usePersistCallback(() =>
    service.updateLayout({ fileTreeOpen: !layout.fileTreeOpen }),
  );
  const handleToggleExpandAll = usePersistCallback(() => {
    setCollapsedPaths(allCollapsed ? new Set() : new Set(renderableFiles.map((file) => file.path)));
  });
  const handleSelectFile = usePersistCallback((path: string) => {
    setSelectedPath(path);
    setCollapsedPaths((prev) => setPathPresence(prev, path, false));
    viewerRef.current?.scrollToFile(path);
  });
  const handleToggleViewed = usePersistCallback((path: string, viewed: boolean) => {
    service.setFileViewed(path, viewed);
    setCollapsedPaths((prev) => setPathPresence(prev, path, viewed));
  });
  const handleLineClick = usePersistCallback((event: CodeReviewLineClickEvent) =>
    setDraftAnchor({ path: event.path, lineNumber: event.lineNumber, side: event.side }),
  );
  const handleSubmitDraft = usePersistCallback(
    (path: string, lineNumber: number, side: CodeReviewLineSide, body: string) => {
      service.addPendingComment(path, lineNumber, side, body);
      setDraftAnchor(undefined);
    },
  );
  const handleCancelDraft = usePersistCallback(() => setDraftAnchor(undefined));
  const renderHeaderMetadata = usePersistCallback((path: string) => (
    <CodeReviewFileViewedToggle
      path={path}
      viewed={viewedSet.has(path)}
      label={t('codeViewed')}
      onToggle={handleToggleViewed}
    />
  ));
  const renderAnnotation = usePersistCallback(
    (path: string, annotation: CodeReviewAnnotation<CodeLineAnnotationPayload>) => (
      <PullRequestCodeAnnotation
        path={path}
        lineNumber={annotation.lineNumber}
        side={annotation.side}
        payload={annotation.metadata}
        onSubmitDraft={handleSubmitDraft}
        onCancelDraft={handleCancelDraft}
      />
    ),
  );

  if (!detail) {
    return null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <CodeReviewToolbar
        diffStyle={layout.diffViewMode}
        wrapLines={layout.diffWrapLines}
        hideTestFiles={layout.hideTestFiles}
        showFileTree={layout.fileTreeOpen}
        allCollapsed={allCollapsed}
        pendingCommentCount={pendingCount}
        labels={toolbarLabels}
        onDiffStyleChange={handleDiffStyleChange}
        onToggleWrap={handleToggleWrap}
        onToggleExpandAll={handleToggleExpandAll}
        onToggleHideTests={handleToggleHideTests}
        onToggleFileTree={handleToggleFileTree}
      />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {layout.fileTreeOpen && treeEntries.length > 0 ? (
          <CodeReviewFileTree
            entries={treeEntries}
            selectedPath={selectedPath}
            headingLabel={t('codeFilesHeading')}
            ariaLabel={t('codeFilesHeading')}
            expandAllLabel={t('codeExpandAll')}
            collapseAllLabel={t('codeCollapseAll')}
            onSelectFile={handleSelectFile}
          />
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {visibleFiles.length === 0 ? (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
              {t('noChangedFiles')}
            </div>
          ) : (
            <>
              {renderableFiles.length > 0 ? (
                <CodeReviewView<CodeLineAnnotationPayload>
                  viewerRef={viewerRef}
                  files={renderableFiles}
                  diffStyle={layout.diffViewMode}
                  wrapLines={layout.diffWrapLines}
                  collapsedPaths={collapsedPaths}
                  annotationsByPath={annotationsByPath}
                  renderHeaderMetadata={renderHeaderMetadata}
                  renderAnnotation={renderAnnotation}
                  onLineClick={handleLineClick}
                />
              ) : null}
              {unavailableFiles.length > 0 ? (
                <div className="flex shrink-0 flex-col gap-2 border-t border-border p-3">
                  {unavailableFiles.map((file) => (
                    <DiffUnavailableState
                      key={file.path}
                      path={file.path}
                      statusBadge={file.status}
                      title={t('codeNoPatchTitle')}
                      description={t('codeNoPatchDescription')}
                    />
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
      {pendingCount > 0 ? <PullRequestComposer /> : null}
    </div>
  );
});
