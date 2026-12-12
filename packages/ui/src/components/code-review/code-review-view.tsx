import {
  CodeView,
  type CodeViewAnnotationArgs,
  type CodeViewDiffItem,
  type CodeViewHandle,
  type CodeViewItem,
  type CodeViewReactOptions,
  type DiffLineAnnotation,
} from '@pierre/diffs/react';
import { memo, type ReactNode, type Ref, useImperativeHandle, useMemo, useRef } from 'react';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/theme';
import type {
  CodeReviewAnnotation,
  CodeReviewLineClickEvent,
  CodeReviewLineSide,
  CodeReviewViewHandle,
  ParsedCodeReviewFile,
} from './diff-patch';
import { DIFF_VIEW_UNSAFE_CSS, resolveDiffThemeName } from './diff-theme';
import { DiffWorkerPoolProvider } from './diff-worker-pool-provider';

export type {
  CodeReviewAnnotation,
  CodeReviewLineClickEvent,
  CodeReviewLineSide,
  CodeReviewViewHandle,
};

export interface CodeReviewViewProps<TData = unknown> {
  readonly files: readonly ParsedCodeReviewFile[];
  readonly diffStyle?: 'unified' | 'split';
  readonly wrapLines?: boolean;
  readonly collapsedPaths?: ReadonlySet<string>;
  readonly annotationsByPath?: ReadonlyMap<string, readonly CodeReviewAnnotation<TData>[]>;
  readonly disableWorkerPool?: boolean;
  readonly viewerRef?: Ref<CodeReviewViewHandle>;
  readonly renderHeaderMetadata?: (path: string) => ReactNode;
  readonly renderAnnotation?: (path: string, annotation: CodeReviewAnnotation<TData>) => ReactNode;
  readonly onLineClick?: (event: CodeReviewLineClickEvent) => void;
  readonly className?: string;
}

const ITEM_METRICS = {
  diffHeaderHeight: 32,
  hunkSeparatorHeight: 24,
  spacing: 0,
  paddingTop: 0,
  paddingBottom: 8,
} as const;

const VIEW_LAYOUT = {
  paddingTop: 0,
  paddingBottom: 0,
  gap: 0,
} as const;

function toPierreSide(side: CodeReviewLineSide): 'deletions' | 'additions' {
  return side === 'LEFT' ? 'deletions' : 'additions';
}

function fromPierreSide(side: 'deletions' | 'additions'): CodeReviewLineSide {
  return side === 'deletions' ? 'LEFT' : 'RIGHT';
}

function CodeReviewViewInner<TData = unknown>({
  files,
  diffStyle = 'unified',
  wrapLines = false,
  collapsedPaths,
  annotationsByPath,
  disableWorkerPool = false,
  viewerRef,
  renderHeaderMetadata,
  renderAnnotation,
  onLineClick,
  className,
}: CodeReviewViewProps<TData>) {
  const { resolvedTheme } = useTheme();
  const themeName = resolveDiffThemeName(resolvedTheme);
  const innerRef = useRef<CodeViewHandle<TData, undefined> | null>(null);

  useImperativeHandle(
    viewerRef,
    () => ({
      scrollToFile(path: string) {
        innerRef.current?.scrollTo({ type: 'item', id: path });
      },
      scrollToLine(path: string, lineNumber: number, side?: CodeReviewLineSide) {
        innerRef.current?.scrollTo({
          type: 'line',
          id: path,
          lineNumber,
          side: side ? toPierreSide(side) : 'additions',
        });
      },
    }),
    [],
  );

  const items = useMemo<CodeViewDiffItem<TData>[]>(() => {
    const result: CodeViewDiffItem<TData>[] = [];
    for (const file of files) {
      if (!file.fileDiff) {
        continue;
      }
      const fileAnnotations = annotationsByPath?.get(file.path);
      const annotations = fileAnnotations?.map(
        (entry) =>
          ({
            lineNumber: entry.lineNumber,
            side: toPierreSide(entry.side),
            metadata: entry.metadata,
          }) as unknown as DiffLineAnnotation<TData>,
      );
      result.push({
        id: file.path,
        type: 'diff',
        fileDiff: file.fileDiff,
        collapsed: collapsedPaths?.has(file.path) ?? false,
        annotations,
      });
    }
    return result;
  }, [annotationsByPath, collapsedPaths, files]);

  const options = useMemo<CodeViewReactOptions<TData, undefined>>(
    () => ({
      theme: themeName,
      themeType: resolvedTheme,
      diffStyle,
      overflow: wrapLines ? 'wrap' : 'scroll',
      diffIndicators: 'bars',
      lineDiffType: 'word-alt',
      unsafeCSS: DIFF_VIEW_UNSAFE_CSS,
      itemMetrics: ITEM_METRICS,
      layout: VIEW_LAYOUT,
      onLineNumberClick: onLineClick
        ? (props, context) => {
            if (!('annotationSide' in props)) {
              return;
            }
            const side = fromPierreSide(props.annotationSide);
            onLineClick({ path: context.item.id, lineNumber: props.lineNumber, side });
          }
        : undefined,
    }),
    [diffStyle, onLineClick, resolvedTheme, themeName, wrapLines],
  );

  const handleRenderHeaderMetadata = useMemo(
    () =>
      renderHeaderMetadata
        ? (item: CodeViewItem<TData>) => renderHeaderMetadata(item.id)
        : undefined,
    [renderHeaderMetadata],
  );

  const handleRenderAnnotation = useMemo(
    () =>
      renderAnnotation
        ? (...args: CodeViewAnnotationArgs<TData>) => {
            const [annotation, , item] = args;
            if (!('side' in annotation) || annotation.metadata === undefined) {
              return null;
            }
            return renderAnnotation(item.id, {
              lineNumber: annotation.lineNumber,
              side: fromPierreSide(annotation.side),
              metadata: annotation.metadata,
            });
          }
        : undefined,
    [renderAnnotation],
  );

  const viewClassName = useMemo(
    () => cn('min-h-0 flex-1 overflow-auto outline-none', className),
    [className],
  );

  return (
    <DiffWorkerPoolProvider>
      <CodeView<TData>
        ref={innerRef}
        items={items}
        options={options}
        disableWorkerPool={disableWorkerPool}
        renderHeaderMetadata={handleRenderHeaderMetadata}
        renderAnnotation={handleRenderAnnotation}
        className={viewClassName}
      />
    </DiffWorkerPoolProvider>
  );
}

export const CodeReviewView = memo(CodeReviewViewInner) as typeof CodeReviewViewInner;
