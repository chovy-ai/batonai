import type { CodeViewLineSelection } from '@pierre/diffs';
import type {
  CodeViewAnnotationArgs,
  CodeViewDiffItem,
  CodeViewItem,
  CodeViewReactOptions,
  DiffLineAnnotation,
  SelectedLineRange,
  SelectionSide,
} from '@pierre/diffs/react';
import type { ReactNode, Ref } from 'react';
import type { ResolvedTheme } from '../../theme/theme';
import {
  type CodeReviewAnnotation,
  type CodeReviewLineClickEvent,
  type CodeReviewLineSide,
  type CodeReviewSelectedLineRange,
  type CodeReviewSelectedLines,
  type CodeReviewViewHandle,
  fnv1a32,
  type ParsedCodeReviewFile,
} from './diff-patch';
import {
  buildDiffLineKindCss,
  DIFF_VIEW_UNSAFE_CSS,
  PREFERRED_HIGHLIGHTER,
  REPLACE_FILE_COUNTS_CSS,
  resolveDiffThemeName,
} from './diff-theme';

export const CODE_REVIEW_ITEM_METRICS = {
  diffHeaderHeight: 32,
  hunkSeparatorHeight: 24,
  spacing: 0,
  paddingTop: 0,
  paddingBottom: 8,
} as const;

export const CODE_REVIEW_VIEW_LAYOUT = {
  paddingTop: 0,
  paddingBottom: 0,
  gap: 0,
} as const;

export function toPierreSide(side: CodeReviewLineSide): SelectionSide {
  return side === 'LEFT' ? 'deletions' : 'additions';
}

export function fromPierreSide(side: SelectionSide | undefined): CodeReviewLineSide {
  return side === 'deletions' ? 'LEFT' : 'RIGHT';
}

export function toPierreSelectedLines(
  selected: CodeReviewSelectedLines | null | undefined,
): CodeViewLineSelection | null | undefined {
  if (selected === undefined) {
    return undefined;
  }
  if (selected === null) {
    return null;
  }
  return {
    id: selected.path,
    range: {
      start: selected.range.start,
      end: selected.range.end,
      ...(selected.range.side ? { side: toPierreSide(selected.range.side) } : {}),
      ...(selected.range.endSide ? { endSide: toPierreSide(selected.range.endSide) } : {}),
    },
  };
}

export function fromPierreSelectedRange(range: SelectedLineRange): CodeReviewSelectedLineRange {
  return {
    start: range.start,
    end: range.end,
    ...(range.side ? { side: fromPierreSide(range.side) } : {}),
    ...(range.endSide ? { endSide: fromPierreSide(range.endSide) } : {}),
  };
}

export function fromPierreSelectedLines(
  selected: CodeViewLineSelection | null,
): CodeReviewSelectedLines | null {
  if (selected === null) {
    return null;
  }
  return {
    path: selected.id,
    range: fromPierreSelectedRange(selected.range),
  };
}

export function buildCodeReviewViewItems<TData>(
  files: readonly ParsedCodeReviewFile[],
  collapsedPaths: ReadonlySet<string> | undefined,
  viewedPaths: ReadonlySet<string> | undefined,
  annotationsByPath: ReadonlyMap<string, readonly CodeReviewAnnotation<TData>[]> | undefined,
): CodeViewDiffItem<TData>[] {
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
    const collapsed = collapsedPaths?.has(file.path) ?? false;
    const viewed = viewedPaths?.has(file.path) ?? false;
    const annotationsSignature = fileAnnotations
      ? fileAnnotations
          .map((entry) => `${entry.side}:${entry.lineNumber}:${entry.versionKey ?? ''}`)
          .join('|')
      : '';
    result.push({
      id: file.path,
      type: 'diff',
      fileDiff: file.fileDiff,
      collapsed,
      annotations,
      version: fnv1a32(
        `${collapsed ? '1' : '0'}:${viewed ? 'v' : ''}:${file.fileDiff.cacheKey ?? ''}:${annotationsSignature}`,
      ),
    });
  }
  return result;
}

export interface BuildCodeReviewOptionsInput {
  readonly resolvedTheme: ResolvedTheme;
  readonly diffStyle: 'unified' | 'split';
  readonly wrapLines: boolean;
  readonly enableGutterUtility: boolean;
  readonly enableLineSelection: boolean;
  readonly replaceFileCounts: boolean;
  readonly removedLineLabel: string;
  readonly addedLineLabel: string;
  readonly onPostRender: (fileContainer: HTMLElement) => void;
  readonly onLineClick?: (event: CodeReviewLineClickEvent) => void;
  readonly onGutterUtilityClick?: (path: string, range: CodeReviewSelectedLineRange) => void;
  readonly onLineSelectionEnd?: (path: string, range: CodeReviewSelectedLineRange | null) => void;
}

export function buildCodeReviewViewOptions<TData>({
  resolvedTheme,
  diffStyle,
  wrapLines,
  enableGutterUtility,
  enableLineSelection,
  replaceFileCounts,
  removedLineLabel,
  addedLineLabel,
  onPostRender,
  onLineClick,
  onGutterUtilityClick,
  onLineSelectionEnd,
}: BuildCodeReviewOptionsInput): CodeViewReactOptions<TData, undefined> {
  const lineKindCss = buildDiffLineKindCss(removedLineLabel, addedLineLabel);
  const unsafeCSS = replaceFileCounts
    ? `${DIFF_VIEW_UNSAFE_CSS}\n${lineKindCss}\n${REPLACE_FILE_COUNTS_CSS}`
    : `${DIFF_VIEW_UNSAFE_CSS}\n${lineKindCss}`;
  return {
    theme: resolveDiffThemeName(resolvedTheme),
    themeType: resolvedTheme,
    preferredHighlighter: PREFERRED_HIGHLIGHTER,
    diffStyle,
    overflow: wrapLines ? 'wrap' : 'scroll',
    diffIndicators: 'bars',
    lineDiffType: 'none',
    stickyHeaders: true,
    unsafeCSS,
    itemMetrics: CODE_REVIEW_ITEM_METRICS,
    layout: CODE_REVIEW_VIEW_LAYOUT,
    enableGutterUtility,
    enableLineSelection,
    onPostRender,
    onGutterUtilityClick: onGutterUtilityClick
      ? (range: SelectedLineRange | null, context: { item: CodeViewItem<TData> }) => {
          if (range) {
            onGutterUtilityClick(context.item.id, fromPierreSelectedRange(range));
          }
        }
      : undefined,
    onLineSelectionEnd: onLineSelectionEnd
      ? (range: SelectedLineRange | null, context: { item: CodeViewItem<TData> }) => {
          onLineSelectionEnd(context.item.id, range ? fromPierreSelectedRange(range) : null);
        }
      : undefined,
    onLineNumberClick: onLineClick
      ? (props, context) => {
          if (!('annotationSide' in props)) {
            return;
          }
          onLineClick({
            path: context.item.id,
            lineNumber: props.lineNumber,
            side: fromPierreSide(props.annotationSide),
          });
        }
      : undefined,
  };
}

export interface CodeReviewViewBodyProps<TData = unknown> {
  readonly files: readonly ParsedCodeReviewFile[];
  readonly diffStyle?: 'unified' | 'split';
  readonly wrapLines?: boolean;
  readonly scopeKey?: string | null;
  readonly collapsedPaths?: ReadonlySet<string>;
  readonly viewedPaths?: ReadonlySet<string>;
  readonly annotationsByPath?: ReadonlyMap<string, readonly CodeReviewAnnotation<TData>[]>;
  readonly selectedLines?: CodeReviewSelectedLines | null;
  readonly onSelectedLinesChange?: (selected: CodeReviewSelectedLines | null) => void;
  readonly enableGutterUtility?: boolean;
  readonly enableLineSelection?: boolean;
  readonly replaceFileCounts?: boolean;
  readonly disableWorkerPool?: boolean;
  readonly loadingLabel?: string;
  readonly expandDiffLabel?: string;
  readonly collapseDiffLabel?: string;
  readonly removedLineLabel?: string;
  readonly addedLineLabel?: string;
  readonly viewerRef?: Ref<CodeReviewViewHandle>;
  readonly renderHeaderPrefix?: (path: string, collapsed: boolean) => ReactNode;
  readonly renderHeaderMetadata?: (path: string) => ReactNode;
  readonly renderAnnotation?: (path: string, annotation: CodeReviewAnnotation<TData>) => ReactNode;
  readonly onToggleCollapse?: (path: string) => void;
  readonly onLineClick?: (event: CodeReviewLineClickEvent) => void;
  readonly onGutterUtilityClick?: (path: string, range: CodeReviewSelectedLineRange) => void;
  readonly onLineSelectionEnd?: (path: string, range: CodeReviewSelectedLineRange | null) => void;
  readonly className?: string;
}

export function createCodeReviewViewHandle(
  reveal: { request(fileKey: string, range?: SelectedLineRange): void },
  scrollRestore: { discard(): void },
): CodeReviewViewHandle {
  return {
    scrollToFile(path: string) {
      scrollRestore.discard();
      reveal.request(path);
    },
    scrollToLine(path: string, lineNumber: number, side?: CodeReviewLineSide) {
      scrollRestore.discard();
      reveal.request(path, {
        start: lineNumber,
        end: lineNumber,
        side: side ? toPierreSide(side) : 'additions',
      });
    },
    scrollToRange(path: string, range: CodeReviewSelectedLineRange) {
      scrollRestore.discard();
      reveal.request(path, {
        start: range.start,
        end: range.end,
        ...(range.side ? { side: toPierreSide(range.side) } : {}),
        ...(range.endSide ? { endSide: toPierreSide(range.endSide) } : {}),
      });
    },
    discardScrollRestore() {
      scrollRestore.discard();
    },
  };
}

export function createHeaderMetadataAdapter<TData>(
  renderHeaderMetadata: ((path: string) => ReactNode) | undefined,
) {
  return renderHeaderMetadata
    ? (item: CodeViewItem<TData>) => renderHeaderMetadata(item.id)
    : undefined;
}

export function createAnnotationAdapter<TData>(
  renderAnnotation:
    | ((path: string, annotation: CodeReviewAnnotation<TData>) => ReactNode)
    | undefined,
) {
  if (!renderAnnotation) {
    return undefined;
  }
  return (...args: CodeViewAnnotationArgs<TData>) => {
    const [annotation, , item] = args;
    if (!('side' in annotation) || annotation.metadata === undefined) {
      return null;
    }
    return renderAnnotation(item.id, {
      lineNumber: annotation.lineNumber,
      side: fromPierreSide(annotation.side),
      metadata: annotation.metadata,
    });
  };
}

function applyShadowA11y(shadow: ShadowRoot): void {
  for (const btn of shadow.querySelectorAll<HTMLButtonElement>('button[data-utility-button]')) {
    if (!btn.getAttribute('aria-label')) {
      btn.setAttribute('aria-label', 'Add comment');
    }
  }
  for (const code of shadow.querySelectorAll<HTMLElement>('code[data-code]')) {
    if (!code.hasAttribute('tabindex')) {
      code.tabIndex = 0;
    }
  }
}

export function enhanceDiffShadowA11y(fileContainer: HTMLElement): void {
  const shadow = fileContainer.shadowRoot;
  if (!shadow) {
    return;
  }
  applyShadowA11y(shadow);
  queueMicrotask(() => applyShadowA11y(shadow));
}
