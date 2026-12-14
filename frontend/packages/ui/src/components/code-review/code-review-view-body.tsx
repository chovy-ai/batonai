import type { CodeViewLineSelection } from '@pierre/diffs';
import { CodeView, type CodeViewHandle, type CodeViewItem } from '@pierre/diffs/react';
import { type MouseEvent, memo, useImperativeHandle, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/theme';
import { CodeReviewHeaderPrefix } from './code-review-header-prefix';
import {
  buildCodeReviewViewItems,
  buildCodeReviewViewOptions,
  type CodeReviewViewBodyProps,
  createAnnotationAdapter,
  createCodeReviewViewHandle,
  createHeaderMetadataAdapter,
  enhanceDiffShadowA11y,
  fromPierreSelectedLines,
  toPierreSelectedLines,
} from './code-review-view-helpers';
import { getDiffHeaderToggleFileKey } from './diff-header-click';
import { useDiffWorkerPoolReady } from './diff-worker-pool-provider';
import { useCodeViewFileReveal } from './use-code-view-file-reveal';
import { useCodeViewScrollRestore } from './use-code-view-scroll-restore';

export type { CodeReviewViewBodyProps };

function CodeReviewViewBodyInner<TData = unknown>(props: CodeReviewViewBodyProps<TData>) {
  const { resolvedTheme } = useTheme();
  const workerPoolReady = useDiffWorkerPoolReady();
  const reveal = useCodeViewFileReveal();
  const scrollRestore = useCodeViewScrollRestore(props.scopeKey ?? null, true, null);

  const attachCodeView = usePersistCallback((handle: CodeViewHandle<TData, undefined> | null) => {
    scrollRestore.attach(handle);
    reveal.attach(handle);
  });
  useImperativeHandle(props.viewerRef, () => createCodeReviewViewHandle(reveal, scrollRestore), [
    reveal,
    scrollRestore,
  ]);

  const items = useMemo(
    () =>
      buildCodeReviewViewItems(
        props.files,
        props.collapsedPaths,
        props.viewedPaths,
        props.annotationsByPath,
      ),
    [props.annotationsByPath, props.collapsedPaths, props.files, props.viewedPaths],
  );
  const pierreSelectedLines = useMemo(
    () => toPierreSelectedLines(props.selectedLines),
    [props.selectedLines],
  );
  const handleSelectedLinesChange = usePersistCallback((next: CodeViewLineSelection | null) =>
    props.onSelectedLinesChange?.(fromPierreSelectedLines(next)),
  );
  const handleHeaderToggle = usePersistCallback((fileKey: string) =>
    props.onToggleCollapse?.(fileKey),
  );
  const handleClickCapture = usePersistCallback((event: MouseEvent<HTMLDivElement>) => {
    const fileKey = props.onToggleCollapse ? getDiffHeaderToggleFileKey(event.nativeEvent) : null;
    if (fileKey) {
      props.onToggleCollapse?.(fileKey);
    }
  });
  const handleCancelReveal = usePersistCallback(() => reveal.cancel());
  const handlePostRender = usePersistCallback((fileContainer: HTMLElement) => {
    enhanceDiffShadowA11y(fileContainer);
    scrollRestore.flush();
    reveal.flush();
  });
  const handleContainerRef = usePersistCallback((node: HTMLDivElement | null) => {
    if (node && node.tabIndex < 0) {
      node.tabIndex = 0;
    }
  });
  const handleScroll = usePersistCallback((scrollTop: number, source: object) =>
    scrollRestore.onScroll(scrollTop, source),
  );

  const options = useMemo(
    () =>
      buildCodeReviewViewOptions<TData>({
        resolvedTheme,
        diffStyle: props.diffStyle ?? 'unified',
        wrapLines: props.wrapLines ?? false,
        enableGutterUtility: props.enableGutterUtility ?? false,
        enableLineSelection: props.enableLineSelection ?? false,
        replaceFileCounts: props.replaceFileCounts ?? false,
        removedLineLabel: props.removedLineLabel ?? 'Removed',
        addedLineLabel: props.addedLineLabel ?? 'Added',
        onPostRender: handlePostRender,
        onLineClick: props.onLineClick,
        onGutterUtilityClick: props.onGutterUtilityClick,
        onLineSelectionEnd: props.onLineSelectionEnd,
      }),
    [
      props.addedLineLabel,
      props.diffStyle,
      props.enableGutterUtility,
      props.enableLineSelection,
      props.onGutterUtilityClick,
      props.onLineClick,
      props.onLineSelectionEnd,
      props.removedLineLabel,
      props.replaceFileCounts,
      props.wrapLines,
      resolvedTheme,
    ],
  );

  const handleRenderHeaderPrefix = useMemo(() => {
    if (props.renderHeaderPrefix) {
      const renderFn = props.renderHeaderPrefix;
      return (item: CodeViewItem<TData>) => renderFn(item.id, item.collapsed === true);
    }
    if (!props.onToggleCollapse) {
      return undefined;
    }
    const expandLabel = props.expandDiffLabel ?? 'Expand diff';
    const collapseLabel = props.collapseDiffLabel ?? 'Collapse diff';
    return (item: CodeViewItem<TData>) => (
      <CodeReviewHeaderPrefix
        fileKey={item.id}
        collapsed={item.collapsed === true}
        expandLabel={expandLabel}
        collapseLabel={collapseLabel}
        onToggle={handleHeaderToggle}
      />
    );
  }, [
    props.collapseDiffLabel,
    props.expandDiffLabel,
    props.onToggleCollapse,
    props.renderHeaderPrefix,
  ]);

  const handleRenderHeaderMetadata = useMemo(
    () => createHeaderMetadataAdapter(props.renderHeaderMetadata),
    [props.renderHeaderMetadata],
  );
  const handleRenderAnnotation = useMemo(
    () => createAnnotationAdapter(props.renderAnnotation),
    [props.renderAnnotation],
  );
  const viewClassName = useMemo(
    () =>
      cn(
        'diff-render-surface [--baton-code-background:var(--baton-background)] @container h-full min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable] outline-none',
        props.className,
      ),
    [props.className],
  );

  if (!(props.disableWorkerPool ?? false) && !workerPoolReady) {
    return (
      <div
        role="status"
        className="flex min-h-0 flex-1 items-center justify-center p-4 text-xs text-muted-foreground"
      >
        {props.loadingLabel ?? 'Loading code…'}
      </div>
    );
  }

  return (
    <div
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      onWheelCapture={handleCancelReveal}
      onTouchStartCapture={handleCancelReveal}
      onPointerDownCapture={handleCancelReveal}
      onKeyDownCapture={handleCancelReveal}
      onClickCapture={handleClickCapture}
    >
      <CodeView<TData>
        ref={attachCodeView}
        containerRef={handleContainerRef}
        items={items}
        options={options}
        selectedLines={pierreSelectedLines}
        onSelectedLinesChange={props.onSelectedLinesChange ? handleSelectedLinesChange : undefined}
        onScroll={handleScroll}
        disableWorkerPool={props.disableWorkerPool ?? false}
        renderHeaderPrefix={handleRenderHeaderPrefix}
        renderHeaderMetadata={handleRenderHeaderMetadata}
        renderAnnotation={handleRenderAnnotation}
        className={viewClassName}
      />
    </div>
  );
}

export const CodeReviewViewBody = memo(CodeReviewViewBodyInner) as typeof CodeReviewViewBodyInner;
