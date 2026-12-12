import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  type CodeReviewAnnotation,
  CodeReviewFileTree,
  CodeReviewFileTreePane,
  CodeReviewFileViewedContext,
  CodeReviewFileViewedToggle,
  CodeReviewToolbar,
  CodeReviewView,
  DiffUnavailableState,
  InlineButton,
  OrphanReviewThreads,
  Popover,
  PopoverPopup,
  PopoverTrigger,
} from '@batonai/ui/components';
import { MessageSquare } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { PullRequestCodeAnnotation } from './pull-request-code-annotation';
import { usePullRequestCodeTabState } from './pull-request-code-fold';
import type { CodeLineAnnotationPayload } from './pull-request-code-logic';
import { PullRequestComposer } from './pull-request-composer';
import { pullRequestMessages } from './pull-request-i18n';

export const PullRequestCodeTab = observer(function PullRequestCodeTab() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const s = usePullRequestCodeTabState(service, t);

  const renderHeaderMetadata = usePersistCallback((path: string) => {
    const file = s.fileByPath.get(path);
    return (
      <CodeReviewFileViewedToggle
        path={path}
        additions={file?.additions ?? 0}
        deletions={file?.deletions ?? 0}
      />
    );
  });

  const renderAnnotation = usePersistCallback(
    (path: string, annotation: CodeReviewAnnotation<CodeLineAnnotationPayload>) => (
      <PullRequestCodeAnnotation
        path={path}
        lineNumber={annotation.lineNumber}
        side={annotation.side}
        payload={annotation.metadata}
        draftAnchor={s.draftAnchor}
        onSubmitDraft={s.onSubmitDraft}
        onCancelDraft={s.onCancelDraft}
      />
    ),
  );

  if (!s.detail) {
    return null;
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <CodeReviewToolbar
        diffStyle={s.layout.diffViewMode}
        wrapLines={s.layout.diffWrapLines}
        ignoreWhitespace={s.ignoreWhitespace}
        hideTestFiles={s.layout.hideTestFiles}
        showFileTree={s.layout.fileTreeOpen}
        allCollapsed={s.allCollapsed}
        fileCount={s.visibleFiles.length}
        testFileCount={s.testFileCount}
        hiddenTestFileCount={s.hiddenTestFileCount}
        diffTruncated={s.detail.diffTruncated}
        pendingCommentCount={s.pendingCount}
        labels={s.toolbarLabels}
        onDiffStyleChange={s.onDiffStyleChange}
        onToggleWrap={s.onToggleWrap}
        onToggleIgnoreWhitespace={s.onToggleIgnoreWhitespace}
        onToggleExpandAll={s.onToggleExpandAll}
        onToggleHideTests={s.onToggleHideTests}
        onShowTestFiles={s.onShowTestFiles}
        onToggleFileTree={s.onToggleFileTree}
      />
      {s.detail.loading && s.rawFiles.length === 0 ? (
        <div
          role="status"
          className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground"
        >
          {t('codeLoadingDiff')}
        </div>
      ) : s.detail.error && s.rawFiles.length === 0 ? (
        <DiffUnavailableState
          title={t('codeDiffErrorTitle')}
          description={t('codeDiffErrorDescription')}
          retryLabel={t('retry')}
          openExternalLabel={t('openOnGithub')}
          externalUrl={s.detail.pullRequest?.htmlUrl}
          technicalDetailsLabel={t('codeTechnicalDetails')}
          technicalDetails={s.detail.error}
          onRetry={s.onRetry}
        />
      ) : s.visibleFiles.length === 0 ? (
        s.hiddenTestFileCount > 0 ? (
          <div className="flex flex-wrap items-center gap-2 px-4 py-5 text-sm text-muted-foreground">
            <p>{t('codeAllTestsHidden')}</p>
            <InlineButton onClick={s.onShowTestFiles}>{t('codeShowTests')}</InlineButton>
          </div>
        ) : (
          <div className="px-4 py-5 text-sm text-muted-foreground">{t('noChangedFiles')}</div>
        )
      ) : (
        <>
          <OrphanReviewThreads
            scopeKey={s.prKey}
            threads={s.orphanThreads}
            headingLabel={t('codeOrphanHeading')}
            countAriaLabel={s.orphanCountLabel}
            lineLabel={s.orphanLineLabel}
            busy={Boolean(s.detail.busyAction)}
            locale={locale}
            cardLabels={s.threadLabels}
            onReply={s.onReplyThread}
            onToggleResolved={s.onToggleThreadResolved}
          />
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <CodeReviewFileViewedContext value={s.viewedContext}>
                <CodeReviewView<CodeLineAnnotationPayload>
                  viewerRef={s.viewerRef}
                  files={s.visibleFiles}
                  scopeKey={s.prKey}
                  diffStyle={s.layout.diffViewMode}
                  wrapLines={s.layout.diffWrapLines}
                  collapsedPaths={s.collapsedPaths}
                  viewedPaths={s.viewedSet}
                  annotationsByPath={s.annotationsByPath}
                  selectedLines={s.selectedLines}
                  onSelectedLinesChange={s.setSelectedLines}
                  enableGutterUtility={s.draftAnchor === undefined}
                  enableLineSelection={s.draftAnchor === undefined}
                  replaceFileCounts
                  loadingLabel={t('codeLoadingDiff')}
                  expandDiffLabel={t('codeExpandDiff')}
                  collapseDiffLabel={t('codeCollapseDiff')}
                  removedLineLabel={t('codeLineRemoved')}
                  addedLineLabel={t('codeLineAdded')}
                  onToggleCollapse={s.onToggleFileCollapse}
                  onGutterUtilityClick={s.onStartComment}
                  onLineSelectionEnd={s.onStartComment}
                  renderHeaderMetadata={renderHeaderMetadata}
                  renderAnnotation={renderAnnotation}
                />
              </CodeReviewFileViewedContext>
            </div>
            {s.layout.fileTreeOpen && s.treeEntries.length > 0 ? (
              <CodeReviewFileTreePane
                width={s.layout.fileTreeWidth}
                resizeLabel={t('codeResizeFileTree')}
                onWidthChange={s.onFileTreeWidthChange}
              >
                <CodeReviewFileTree
                  entries={s.treeEntries}
                  selectedPath={s.selectedPath}
                  expansionKey={s.prKey}
                  headingLabel={t('codeFilesHeading')}
                  ariaLabel={t('codeFilesHeading')}
                  expandAllLabel={t('codeExpandAll')}
                  collapseAllLabel={t('codeCollapseAll')}
                  onSelectFile={s.onSelectFile}
                />
              </CodeReviewFileTreePane>
            ) : null}
          </div>
        </>
      )}
      {s.pendingCount > 0 ? (
        <div className="pointer-events-none absolute right-4 bottom-4 z-20 flex justify-end">
          <Popover>
            <PopoverTrigger
              render={
                <Button size="sm" variant="default" className="pointer-events-auto shadow-md" />
              }
            >
              <MessageSquare aria-hidden className="size-3.5" />
              <span>{t('codeSubmitReviewTrigger', { count: s.pendingCount })}</span>
            </PopoverTrigger>
            <PopoverPopup align="end" side="top" className="w-96 p-0">
              <PullRequestComposer />
            </PopoverPopup>
          </Popover>
        </div>
      ) : null}
    </div>
  );
});
