import { themeManager } from '@batonai/ui';
import {
  buildCodeReviewTreeEntries,
  type CodeReviewAnnotation,
  CodeReviewAnnotationContainer,
  CodeReviewFileTree,
  CodeReviewFileTreePane,
  CodeReviewFileViewedContext,
  CodeReviewFileViewedToggle,
  CodeReviewToolbar,
  type CodeReviewToolbarLabels,
  CodeReviewView,
  DiffCommentAnnotation,
  DiffUnavailableState,
  DiffWithheldNotice,
  InlineButton,
  InlineReviewThreadCard,
  type InlineReviewThreadCardLabels,
  InlineReviewThreads,
  OrphanReviewThreads,
  type ParsedCodeReviewFile,
  PendingReviewCommentCard,
  type PullRequestReviewThreadView,
  parseCodeReviewFiles,
  SharedTooltipProvider,
  sortDiffFiles,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useMemo, useState } from 'react';

const SAMPLE_RAW_FILES = [
  {
    path: 'packages/features/pull-request/src/views/pull-request-code-fold.ts',
    status: 'added',
    additions: 14,
    deletions: 0,
    patch: [
      '@@ -0,0 +1,14 @@',
      '+export type DiffFoldOverride = "expanded" | "folded" | null;',
      '+',
      '+export function isFileDiffCollapsed(',
      '+  fileKey: string,',
      '+  override: DiffFoldOverride,',
      '+  choices: ReadonlyMap<string, boolean>,',
      '+  viewed = false,',
      '+): boolean {',
      '+  const explicit = choices.get(fileKey);',
      '+  if (explicit !== undefined) {',
      '+    return explicit;',
      '+  }',
      '+  return override === null ? viewed : override === "folded";',
      '+}',
    ].join('\n'),
  },
  {
    path: 'packages/features/pull-request/src/views/pull-request-code-tab.tsx',
    status: 'modified',
    additions: 9,
    deletions: 5,
    patch: [
      '@@ -32,10 +32,16 @@ export const PullRequestCodeTab = observer(function PullRequestCodeTab() {',
      '   const { activeDetail: detail, layout } = service.model;',
      '   const rawFiles = detail?.files ?? [];',
      '-  const { visibleFiles, renderableFiles } = useMemo(',
      '-    () => prepareCodeReviewFiles(rawFiles, layout.hideTestFiles),',
      '-    [layout.hideTestFiles, rawFiles],',
      '-  );',
      '+  const { visibleFiles, testFileCount, hiddenTestFileCount } = useMemo(',
      '+    () =>',
      '+      prepareCodeReviewFiles(',
      '+        rawFiles,',
      '+        layout.hideTestFiles,',
      '+        detail?.unifiedDiff,',
      '+        ignoreWhitespace,',
      '+      ),',
      '+    [detail?.unifiedDiff, ignoreWhitespace, layout.hideTestFiles, rawFiles],',
      '+  );',
      '   const viewedSet = useMemo(() => new Set(detail?.viewedPaths ?? []), [detail?.viewedPaths]);',
      '-  const treeEntries = buildCodeReviewTreeEntries(visibleFiles, viewedSet);',
      '+  const treeEntries = useMemo(() => buildCodeReviewTreeEntries(visibleFiles, viewedSet), [viewedSet, visibleFiles]);',
      '   return <CodeReviewView files={visibleFiles} diffStyle={layout.diffViewMode} />;',
      ' });',
    ].join('\n'),
  },
  {
    path: 'packages/features/pull-request/src/views/pull-request-code-fold.test.ts',
    status: 'added',
    additions: 6,
    deletions: 0,
    patch: [
      '@@ -0,0 +1,6 @@',
      '+import { describe, expect, it } from "vitest";',
      '+import { isFileDiffCollapsed } from "./pull-request-code-fold";',
      '+',
      '+describe("pull-request-code-fold", () => {',
      '+  it("folds viewed files when override is null", () => expect(isFileDiffCollapsed("a", null, new Map(), true)).toBe(true));',
      '+});',
    ].join('\n'),
  },
  {
    path: 'packages/ui/package.json',
    status: 'modified',
    additions: 2,
    deletions: 2,
    patch: [
      '@@ -10,4 +10,4 @@',
      '   "dependencies": {',
      '-    "@pierre/diffs": "1.7.0-beta.4",',
      '-    "@pierre/trees": "0.1.0"',
      '+      "@pierre/diffs": "1.7.0-beta.4",',
      '+      "@pierre/trees": "0.1.0"',
      '   }',
    ].join('\n'),
  },
  {
    path: 'pnpm-lock.yaml',
    status: 'modified',
    additions: 2,
    deletions: 1,
    patch: [
      '@@ -1,2 +1,3 @@',
      ' lockfileVersion: "9.0"',
      '-patchedDependencies: {}',
      '+patchedDependencies:',
      '+  "@pierre/diffs@1.7.0-beta.4": patches/@pierre__diffs@1.7.0-beta.4.patch',
    ].join('\n'),
  },
];

const SAMPLE_FILES = sortDiffFiles(
  parseCodeReviewFiles(SAMPLE_RAW_FILES, undefined, {
    compactPartialHunkOffsets: true,
    embedNoPatchFiles: true,
  }),
);

const SAMPLE_FILES_IGNORE_WS = sortDiffFiles(
  parseCodeReviewFiles(SAMPLE_RAW_FILES, undefined, {
    ignoreWhitespace: true,
    compactPartialHunkOffsets: true,
    embedNoPatchFiles: true,
  }),
);

const TOOLBAR_LABELS: CodeReviewToolbarLabels = {
  fileCount: '5 files',
  hiddenTestFiles: '1 test file hidden',
  viewedProgress: '2 / 5 viewed',
  viewedLocalHint:
    'Viewed marks are saved locally on this device and do not sync to GitHub web UI.',
  diffTruncatedWarning: 'Pull request diff was truncated due to size.',
  diffOptions: 'Diff options',
  diffLayout: 'Diff layout',
  hideWhitespace: 'Hide whitespace changes',
  showWhitespace: 'Show whitespace changes',
  unified: 'Unified',
  split: 'Split',
  wrapLines: 'Wrap lines',
  unwrapLines: 'Disable line wrapping',
  expandAll: 'Expand all',
  collapseAll: 'Collapse all',
  hideTests: 'Hide test files',
  showTests: 'Show test files',
  toggleTree: 'Toggle file tree',
  showTree: 'Show file tree',
  hideTree: 'Hide file tree',
};

const THREAD_LABELS: InlineReviewThreadCardLabels = {
  open: 'Open',
  resolved: 'Resolved',
  outdated: 'Outdated',
  commentCount: (count: number) => (count === 1 ? '1 comment' : `${count} comments`),
  resolve: 'Resolve',
  unresolve: 'Unresolve',
  replyAction: 'Reply',
  replyPlaceholder: 'Reply to this review conversation…',
  cancel: 'Cancel',
};

const OPEN_THREAD: PullRequestReviewThreadView = {
  nativeRef: 'PRRT_open_1',
  path: 'packages/features/pull-request/src/views/pull-request-code-tab.tsx',
  line: 38,
  isResolved: false,
  isOutdated: false,
  comments: [
    {
      id: 101,
      author: { login: 'maya-lin' },
      body: 'Nice catch passing `detail?.unifiedDiff` as fallback. Should we also clear `selectedLines` when `ignoreWhitespace` toggles?',
      createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    },
    {
      id: 102,
      author: { login: 'chovy' },
      body: 'Yes! Already clearing both `draftAnchor` and `selectedLines` in `onToggleIgnoreWhitespace`.',
      createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
    },
  ],
};

const RESOLVED_THREAD: PullRequestReviewThreadView = {
  nativeRef: 'PRRT_resolved_1',
  path: 'packages/features/pull-request/src/views/pull-request-code-tab.tsx',
  line: 34,
  isResolved: true,
  isOutdated: false,
  comments: [
    {
      id: 201,
      author: { login: 'alex-chen' },
      body: 'Confirmed this memo dependency array includes `ignoreWhitespace`.',
      createdAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
    },
    {
      id: 202,
      author: { login: 'sara-wu' },
      body: 'Looks good to me.',
      createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    },
  ],
};

const ORPHAN_THREADS: PullRequestReviewThreadView[] = [
  {
    nativeRef: 'PRRT_orphan_1',
    path: 'packages/features/pull-request/src/views/legacy-code-viewer.tsx',
    line: 84,
    isResolved: false,
    isOutdated: true,
    comments: [
      {
        id: 301,
        author: { login: 'dylan-park' },
        body: 'This file was removed in the latest push; double-checking no references remain in `views/index.ts`.',
        createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
      },
    ],
  },
];

interface StoryAnnotationPayload {
  readonly threads?: readonly PullRequestReviewThreadView[];
  readonly pending?: { readonly id: string; readonly body: string };
  readonly composing?: boolean;
  readonly withheld?: boolean;
}

const meta = {
  title: 'CodeReview/CodeReviewView',
  component: CodeReviewView,
  args: {
    files: SAMPLE_FILES,
    diffStyle: 'unified',
    wrapLines: false,
    disableWorkerPool: true,
  },
  decorators: [
    (Story, { globals }) => {
      useEffect(() => {
        const mode =
          globals.theme === 'dark' || globals.theme === 'light' ? globals.theme : 'system';
        themeManager.setMode(mode);
      }, [globals.theme]);
      return (
        <SharedTooltipProvider>
          <div className="bg-background text-foreground">
            <Story />
          </div>
        </SharedTooltipProvider>
      );
    },
  ],
} satisfies Meta<typeof CodeReviewView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Unified: Story = {
  render: () => (
    <div className="flex h-[520px] w-full flex-col border border-border bg-background">
      <CodeReviewView files={SAMPLE_FILES} diffStyle="unified" disableWorkerPool />
    </div>
  ),
};

export const Split: Story = {
  render: () => (
    <div className="flex h-[520px] w-full flex-col border border-border bg-background">
      <CodeReviewView files={SAMPLE_FILES} diffStyle="split" disableWorkerPool />
    </div>
  ),
};

/** V4-1: Wide vs Narrow responsive h-10 toolbar with truncation warning, hidden test link, and Settings2 menu. */
export const ToolbarWideAndNarrow: Story = {
  render: () => {
    const [diffStyle, setDiffStyle] = useState<'unified' | 'split'>('unified');
    const [wrapLines, setWrapLines] = useState(false);
    const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
    const [hideTestFiles, setHideTestFiles] = useState(true);
    const [showFileTree, setShowFileTree] = useState(true);
    const [allCollapsed, setAllCollapsed] = useState(false);

    return (
      <div className="flex flex-col gap-6 p-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">Wide container (1120px)</p>
          <div className="w-[1120px] max-w-full overflow-hidden rounded-lg border border-border">
            <CodeReviewToolbar
              diffStyle={diffStyle}
              wrapLines={wrapLines}
              ignoreWhitespace={ignoreWhitespace}
              hideTestFiles={hideTestFiles}
              showFileTree={showFileTree}
              allCollapsed={allCollapsed}
              fileCount={5}
              testFileCount={1}
              hiddenTestFileCount={hideTestFiles ? 1 : 0}
              diffTruncated
              labels={TOOLBAR_LABELS}
              onDiffStyleChange={setDiffStyle}
              onToggleWrap={() => setWrapLines((v) => !v)}
              onToggleIgnoreWhitespace={() => setIgnoreWhitespace((v) => !v)}
              onToggleExpandAll={() => setAllCollapsed((v) => !v)}
              onToggleHideTests={() => setHideTestFiles((v) => !v)}
              onShowTestFiles={() => setHideTestFiles(false)}
              onToggleFileTree={() => setShowFileTree((v) => !v)}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">Narrow container (420px)</p>
          <div className="w-[420px] max-w-full overflow-hidden rounded-lg border border-border">
            <CodeReviewToolbar
              diffStyle={diffStyle}
              wrapLines={wrapLines}
              ignoreWhitespace={ignoreWhitespace}
              hideTestFiles={false}
              showFileTree={showFileTree}
              allCollapsed={allCollapsed}
              fileCount={5}
              testFileCount={1}
              hiddenTestFileCount={0}
              diffTruncated
              labels={TOOLBAR_LABELS}
              onDiffStyleChange={setDiffStyle}
              onToggleWrap={() => setWrapLines((v) => !v)}
              onToggleIgnoreWhitespace={() => setIgnoreWhitespace((v) => !v)}
              onToggleExpandAll={() => setAllCollapsed((v) => !v)}
              onToggleHideTests={() => setHideTestFiles((v) => !v)}
              onToggleFileTree={() => setShowFileTree((v) => !v)}
            />
          </div>
        </div>
      </div>
    );
  },
};

/** V4-2 & V4-3: Unified diff with right-hand resizable colored file tree and Viewed checkboxes. */
export const UnifiedWithRightTree: Story = {
  parameters: {
    a11y: {
      config: {
        // @pierre/trees renders git status glyph ('A'/'M') inside Shadow DOM treeitems alongside filename aria-label.
        rules: [{ id: 'label-content-name-mismatch', enabled: false }],
      },
    },
  },
  render: () => {
    const [diffStyle, setDiffStyle] = useState<'unified' | 'split'>('unified');
    const [wrapLines, setWrapLines] = useState(false);
    const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
    const [showFileTree, setShowFileTree] = useState(true);
    const [treeWidth, setTreeWidth] = useState(290);
    const [viewed, setViewed] = useState<ReadonlySet<string>>(
      () => new Set(['packages/ui/package.json', 'pnpm-lock.yaml']),
    );
    const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
      () => new Set(['pnpm-lock.yaml']),
    );
    const [selectedPath, setSelectedPath] = useState<string>(
      'packages/features/pull-request/src/views/pull-request-code-tab.tsx',
    );

    const files = ignoreWhitespace ? SAMPLE_FILES_IGNORE_WS : SAMPLE_FILES;
    const fileByPath = useMemo(() => new Map(files.map((f) => [f.path, f])), [files]);
    const treeEntries = useMemo(() => buildCodeReviewTreeEntries(files, viewed), [files, viewed]);

    const viewedCtx = useMemo(
      () => ({
        enabled: true,
        isViewed: (path: string) => viewed.has(path),
        label: 'Viewed',
        onToggleViewed: (path: string, next: boolean) => {
          setViewed((prev) => {
            const copy = new Set(prev);
            if (next) {
              copy.add(path);
            } else {
              copy.delete(path);
            }
            return copy;
          });
          setCollapsed((prev) => {
            const copy = new Set(prev);
            if (next) {
              copy.add(path);
            } else {
              copy.delete(path);
            }
            return copy;
          });
        },
      }),
      [viewed],
    );

    return (
      <div className="flex h-[680px] w-full flex-col overflow-hidden rounded-lg border border-border bg-background">
        <CodeReviewToolbar
          diffStyle={diffStyle}
          wrapLines={wrapLines}
          ignoreWhitespace={ignoreWhitespace}
          hideTestFiles={false}
          showFileTree={showFileTree}
          allCollapsed={collapsed.size === files.length}
          fileCount={files.length}
          testFileCount={1}
          hiddenTestFileCount={0}
          labels={{
            ...TOOLBAR_LABELS,
            viewedProgress: `${viewed.size} / ${files.length} viewed`,
          }}
          onDiffStyleChange={setDiffStyle}
          onToggleWrap={() => setWrapLines((v) => !v)}
          onToggleIgnoreWhitespace={() => setIgnoreWhitespace((v) => !v)}
          onToggleExpandAll={() =>
            setCollapsed((prev) =>
              prev.size === files.length ? new Set() : new Set(files.map((f) => f.path)),
            )
          }
          onToggleHideTests={() => {}}
          onToggleFileTree={() => setShowFileTree((v) => !v)}
        />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <CodeReviewFileViewedContext value={viewedCtx}>
              <CodeReviewView
                files={files}
                diffStyle={diffStyle}
                wrapLines={wrapLines}
                collapsedPaths={collapsed}
                viewedPaths={viewed}
                replaceFileCounts
                enableGutterUtility
                enableLineSelection
                disableWorkerPool
                onToggleCollapse={(path) =>
                  setCollapsed((prev) => {
                    const next = new Set(prev);
                    if (next.has(path)) {
                      next.delete(path);
                    } else {
                      next.add(path);
                    }
                    return next;
                  })
                }
                renderHeaderMetadata={(path) => {
                  const f = fileByPath.get(path);
                  return (
                    <CodeReviewFileViewedToggle
                      path={path}
                      additions={f?.additions ?? 0}
                      deletions={f?.deletions ?? 0}
                    />
                  );
                }}
              />
            </CodeReviewFileViewedContext>
          </div>
          {showFileTree ? (
            <CodeReviewFileTreePane
              width={treeWidth}
              resizeLabel="Resize changed files tree"
              onWidthChange={setTreeWidth}
            >
              <CodeReviewFileTree
                entries={treeEntries}
                selectedPath={selectedPath}
                expansionKey="story-unified"
                headingLabel="Files"
                ariaLabel="Changed files"
                expandAllLabel="Expand all folders"
                collapseAllLabel="Collapse all folders"
                onSelectFile={setSelectedPath}
              />
            </CodeReviewFileTreePane>
          ) : null}
        </div>
      </div>
    );
  },
};

/** V4-2b: Split layout + Wrap lines + Hide whitespace changes active. */
export const SplitWrapIgnoreWhitespace: Story = {
  render: () => {
    const wsFiles = [
      ...SAMPLE_FILES_IGNORE_WS.filter((f) => f.path === 'packages/ui/package.json'),
      ...SAMPLE_FILES_IGNORE_WS.filter((f) => f.path !== 'packages/ui/package.json'),
    ];
    const fileByPath = new Map(wsFiles.map((f) => [f.path, f]));
    const viewedCtx = {
      enabled: true,
      isViewed: () => false,
      label: 'Viewed',
      onToggleViewed: () => {},
    };
    return (
      <div className="flex h-[640px] w-full flex-col overflow-hidden rounded-lg border border-border bg-background">
        <CodeReviewToolbar
          diffStyle="split"
          wrapLines
          ignoreWhitespace
          hideTestFiles={false}
          showFileTree={false}
          allCollapsed={false}
          fileCount={wsFiles.length}
          testFileCount={1}
          labels={{ ...TOOLBAR_LABELS, viewedProgress: '0 / 5 viewed' }}
          onDiffStyleChange={() => {}}
          onToggleWrap={() => {}}
          onToggleIgnoreWhitespace={() => {}}
          onToggleExpandAll={() => {}}
          onToggleHideTests={() => {}}
          onToggleFileTree={() => {}}
        />
        <CodeReviewFileViewedContext value={viewedCtx}>
          <CodeReviewView
            files={wsFiles}
            diffStyle="split"
            wrapLines
            replaceFileCounts
            disableWorkerPool
            onToggleCollapse={() => {}}
            renderHeaderMetadata={(path) => {
              const f = fileByPath.get(path);
              return (
                <CodeReviewFileViewedToggle
                  path={path}
                  additions={f?.additions ?? 0}
                  deletions={f?.deletions ?? 0}
                />
              );
            }}
          />
        </CodeReviewFileViewedContext>
      </div>
    );
  },
};

/** V4-4: Viewed files automatically folded to 32px headers with chevron, +N -M, and checked Checkbox. */
export const ViewedFoldedHeaders: Story = {
  render: () => {
    const viewed = new Set([
      'packages/features/pull-request/src/views/pull-request-code-fold.ts',
      'packages/features/pull-request/src/views/pull-request-code-fold.test.ts',
      'packages/ui/package.json',
      'pnpm-lock.yaml',
    ]);
    const fileByPath = new Map(SAMPLE_FILES.map((f) => [f.path, f]));
    const viewedCtx = {
      enabled: true,
      isViewed: (path: string) => viewed.has(path),
      label: 'Viewed',
      onToggleViewed: () => {},
    };
    return (
      <div className="flex h-[540px] w-full flex-col overflow-hidden rounded-lg border border-border bg-background">
        <CodeReviewToolbar
          diffStyle="unified"
          wrapLines={false}
          ignoreWhitespace={false}
          hideTestFiles={false}
          showFileTree={false}
          allCollapsed={false}
          fileCount={SAMPLE_FILES.length}
          testFileCount={1}
          labels={{ ...TOOLBAR_LABELS, viewedProgress: '4 / 5 viewed' }}
          onDiffStyleChange={() => {}}
          onToggleWrap={() => {}}
          onToggleIgnoreWhitespace={() => {}}
          onToggleExpandAll={() => {}}
          onToggleHideTests={() => {}}
          onToggleFileTree={() => {}}
        />
        <CodeReviewFileViewedContext value={viewedCtx}>
          <CodeReviewView
            files={SAMPLE_FILES}
            diffStyle="unified"
            collapsedPaths={viewed}
            viewedPaths={viewed}
            replaceFileCounts
            disableWorkerPool
            onToggleCollapse={() => {}}
            renderHeaderMetadata={(path) => {
              const f = fileByPath.get(path);
              return (
                <CodeReviewFileViewedToggle
                  path={path}
                  additions={f?.additions ?? 0}
                  deletions={f?.deletions ?? 0}
                />
              );
            }}
          />
        </CodeReviewFileViewedContext>
      </div>
    );
  },
};

/** V4-5: Line selection with 4px blue left indicator bar + compact inline DiffCommentAnnotation. */
export const GutterAndInlineCommentDraft: Story = {
  render: () => {
    const targetPath = 'packages/features/pull-request/src/views/pull-request-code-tab.tsx';
    const singleFile = SAMPLE_FILES.filter((f) => f.path === targetPath);
    const annotationsByPath = new Map<string, CodeReviewAnnotation<StoryAnnotationPayload>[]>([
      [
        targetPath,
        [
          {
            lineNumber: 40,
            side: 'RIGHT',
            versionKey: 'draft-40',
            metadata: { composing: true },
          },
        ],
      ],
    ]);
    return (
      <div className="flex h-[540px] w-full flex-col overflow-hidden rounded-lg border border-border bg-background">
        <CodeReviewView<StoryAnnotationPayload>
          files={singleFile}
          diffStyle="unified"
          selectedLines={{ path: targetPath, range: { start: 38, end: 40, side: 'RIGHT' } }}
          annotationsByPath={annotationsByPath}
          enableGutterUtility
          enableLineSelection
          replaceFileCounts
          disableWorkerPool
          onToggleCollapse={() => {}}
          renderHeaderMetadata={(path) => (
            <CodeReviewFileViewedToggle path={path} additions={9} deletions={5} />
          )}
          renderAnnotation={(path, annotation) => (
            <CodeReviewAnnotationContainer>
              {annotation.metadata.composing ? (
                <DiffCommentAnnotation
                  path={path}
                  lineNumber={annotation.lineNumber}
                  side={annotation.side}
                  text="Consider memoizing `viewedSet` alongside `visibleFiles` so header portals stay stable."
                  placeholder="Add an inline comment…"
                  submitLabel="Add to review"
                  cancelLabel="Cancel"
                  shortcutHint="⌘ + Enter to send"
                  focusOnMount={false}
                  onSubmit={() => {}}
                  onCancel={() => {}}
                />
              ) : null}
            </CodeReviewAnnotationContainer>
          )}
        />
      </div>
    );
  },
};

/** V4-6: Resolved trailing avatar pill, Open inline review thread, dashed Pending comment, and Orphan Threads. */
export const InlineThreadsPendingAndOrphans: Story = {
  render: () => {
    const targetPath = 'packages/features/pull-request/src/views/pull-request-code-tab.tsx';
    const singleFile = SAMPLE_FILES.filter((f) => f.path === targetPath);
    const annotationsByPath = new Map<string, CodeReviewAnnotation<StoryAnnotationPayload>[]>([
      [
        targetPath,
        [
          {
            lineNumber: 34,
            side: 'RIGHT',
            versionKey: 'resolved-34',
            metadata: { threads: [RESOLVED_THREAD] },
          },
          {
            lineNumber: 38,
            side: 'RIGHT',
            versionKey: 'open-38',
            metadata: { threads: [OPEN_THREAD] },
          },
          {
            lineNumber: 40,
            side: 'RIGHT',
            versionKey: 'pending-40',
            metadata: {
              pending: {
                id: 'pending-1',
                body: 'Let us add a regression test for toggling **Hide whitespace changes** while a draft is open.',
              },
            },
          },
        ],
      ],
    ]);

    return (
      <div className="flex h-[900px] w-full flex-col overflow-hidden rounded-lg border border-border bg-background">
        <OrphanReviewThreads
          scopeKey="story-orphans"
          threads={ORPHAN_THREADS}
          headingLabel="Conversations not on the current diff"
          countAriaLabel={(count) => `${count} conversations`}
          lineLabel={(line) => `Line ${line}`}
          defaultOpen
          cardLabels={THREAD_LABELS}
          onReply={() => true}
          onToggleResolved={() => true}
        />
        <CodeReviewView<StoryAnnotationPayload>
          files={singleFile}
          diffStyle="unified"
          annotationsByPath={annotationsByPath}
          replaceFileCounts
          disableWorkerPool
          onToggleCollapse={() => {}}
          renderHeaderMetadata={(path) => (
            <CodeReviewFileViewedToggle path={path} additions={9} deletions={5} />
          )}
          renderAnnotation={(_path, annotation) => (
            <CodeReviewAnnotationContainer>
              {annotation.metadata.threads ? (
                <InlineReviewThreads
                  threads={annotation.metadata.threads}
                  resolvedLabel={(c) =>
                    c === 1 ? 'Resolved conversation' : `${c} resolved conversations`
                  }
                  renderThread={(thread, hidden) => (
                    <InlineReviewThreadCard
                      key={thread.nativeRef}
                      scopeKey="story-inline"
                      reviewThread={thread}
                      hidden={hidden}
                      labels={THREAD_LABELS}
                      onReply={() => true}
                      onToggleResolved={() => true}
                    />
                  )}
                />
              ) : null}
              {annotation.metadata.pending ? (
                <PendingReviewCommentCard
                  id={annotation.metadata.pending.id}
                  body={annotation.metadata.pending.body}
                  pendingBadgeLabel="Pending. Sent when you submit the review"
                  editLabel="Edit"
                  deleteLabel="Delete"
                  saveLabel="Save"
                  cancelLabel="Cancel"
                  onUpdate={() => {}}
                  onRemove={() => {}}
                />
              ) : null}
            </CodeReviewAnnotationContainer>
          )}
        />
      </div>
    );
  },
};

/** V4-7: Embedded 0-hunk no-patch file notice, all-tests-hidden empty state, and full-page DiffUnavailableState. */
export const NoPatchEmptyAndErrorStates: Story = {
  render: () => {
    const noPatchFiles: readonly ParsedCodeReviewFile[] = parseCodeReviewFiles(
      [
        {
          path: 'assets/architecture-diagram.png',
          status: 'added',
          additions: 0,
          deletions: 0,
          patch: '',
        },
        {
          path: 'packages/proto/generated/schema.pb.ts',
          status: 'modified',
          additions: 4820,
          deletions: 1205,
          patch: '',
        },
      ],
      undefined,
      { embedNoPatchFiles: true },
    );
    const fileByPath = new Map(noPatchFiles.map((f) => [f.path, f]));
    const annotationsByPath = new Map<string, CodeReviewAnnotation<StoryAnnotationPayload>[]>(
      noPatchFiles.map((f) => [
        f.path,
        [
          {
            lineNumber: 0,
            side: 'RIGHT',
            versionKey: 'withheld',
            metadata: { withheld: true },
          },
        ],
      ]),
    );
    return (
      <div className="flex flex-col gap-4 p-4">
        <div className="flex h-[220px] flex-col overflow-hidden rounded-lg border border-border bg-background">
          <CodeReviewView<StoryAnnotationPayload>
            files={noPatchFiles}
            diffStyle="unified"
            annotationsByPath={annotationsByPath}
            replaceFileCounts
            disableWorkerPool
            onToggleCollapse={() => {}}
            renderHeaderMetadata={(path) => {
              const f = fileByPath.get(path);
              return (
                <CodeReviewFileViewedToggle
                  path={path}
                  additions={f?.additions ?? 0}
                  deletions={f?.deletions ?? 0}
                />
              );
            }}
            renderAnnotation={(_path, annotation) => (
              <CodeReviewAnnotationContainer>
                {annotation.metadata.withheld ? (
                  <DiffWithheldNotice message="GitHub did not provide a patch for this file (binary or too large)." />
                ) : null}
              </CodeReviewAnnotationContainer>
            )}
          />
        </div>
        <div className="rounded-lg border border-border bg-background">
          <CodeReviewToolbar
            diffStyle="unified"
            wrapLines={false}
            ignoreWhitespace={false}
            hideTestFiles
            showFileTree={false}
            allCollapsed={false}
            fileCount={0}
            testFileCount={3}
            hiddenTestFileCount={3}
            labels={{ ...TOOLBAR_LABELS, fileCount: '0 files' }}
            onDiffStyleChange={() => {}}
            onToggleWrap={() => {}}
            onToggleIgnoreWhitespace={() => {}}
            onToggleExpandAll={() => {}}
            onToggleHideTests={() => {}}
            onToggleFileTree={() => {}}
          />
          <div className="flex flex-wrap items-center gap-2 px-4 py-5 text-sm text-muted-foreground">
            <p>All changed files in this pull request are test files and hidden.</p>
            <InlineButton onClick={() => {}}>Show test files</InlineButton>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-background">
          <DiffUnavailableState
            title="Could not load pull request diff"
            description="GitHub returned HTTP 406 because this pull request exceeds the maximum diff size. Try again or view it on GitHub."
            retryLabel="Try again"
            openExternalLabel="Open on GitHub"
            externalUrl="https://github.com/example/batonai/pull/42"
            technicalDetailsLabel="Technical details"
            technicalDetails="gh api repos/example/batonai/pulls/42 --header Accept:application/vnd.github.v3.diff exited with status 1 (HTTP 406: Sorry, the diff exceeded the maximum number of lines)."
            onRetry={() => {}}
          />
        </div>
      </div>
    );
  },
};
