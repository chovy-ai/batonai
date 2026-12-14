import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from '../src/components/button/button';
import { SharedTooltipProvider } from '../src/components/shared-tooltip/shared-tooltip-provider';
import { SubtasksPanel } from '../src/components/work-activity/subtasks-panel';
import { DiffSurface } from '../src/components/workspace-diff/diff-surface';
import { FilePreviewSurface } from '../src/components/workspace-files/file-preview-surface';
import { WorkspaceFileTree } from '../src/components/workspace-files/workspace-file-tree';
import { PreviewChromeRow } from '../src/components/workspace-preview/preview-chrome-row';
import { PreviewEmptyState } from '../src/components/workspace-preview/preview-empty-state';
import { ArrowLeft, ArrowUpRight, Bot, Trash2, X } from '../src/icons';

const meta = {
  title: 'Workspace/WorkspaceSurfaces',
  decorators: [
    (Story) => (
      <SharedTooltipProvider>
        <Story />
      </SharedTooltipProvider>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const DIFF_LABELS = {
  scopeLabel: 'Changes',
  filesHeader: 'Files',
  toggleFileTree: 'Toggle file tree',
  unifiedLabel: 'Unified diff',
  splitLabel: 'Split diff',
  wordWrap: 'Word wrap',
  hideWhitespace: 'Hide whitespace changes',
  showWhitespace: 'Show whitespace changes',
  hideTests: 'Hide test files',
  showTests: 'Show test files',
  collapseAll: 'Collapse all files',
  expandAll: 'Expand all files',
  refresh: 'Refresh diff',
  copyPath: 'Copy path',
  copiedPath: 'Copied',
  openFile: 'Open file',
  loadingDiff: 'Loading diff…',
  emptyDiff: 'No textual diff available.',
  emptyTitle: 'No local changes',
  emptyDescription: 'Edits produced in this workspace will appear here.',
  retry: 'Retry',
};

const FILE_TREE_LABELS = {
  rootLabel: 'batonai',
  filterPlaceholder: 'Search files',
  openInEditor: 'Open in editor',
  emptyTitle: 'Empty folder',
  emptyDescription: 'No files in this directory.',
  truncatedNotice: 'More entries available.',
  loading: 'Loading files…',
  refresh: 'Refresh files',
  expandAll: 'Expand all folders',
  collapseAll: 'Collapse all folders',
  noMatches: 'No matching files.',
  clearFilter: 'Clear search',
};

const FILE_PREVIEW_LABELS = {
  toggleTree: 'Toggle file explorer',
  wordWrap: 'Toggle word wrap',
  copyPath: 'Copy path',
  copiedPath: 'Copied',
  previewMode: 'Rendered preview',
  sourceMode: 'View source',
  truncatedBanner: 'Preview limited to the first 1 MB of this file.',
  loading: 'Loading file…',
  openLightbox: 'Open full image preview',
  retry: 'Try again',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fitImage: 'Fit image',
  actualSize: 'Actual image size',
  imageLoading: 'Loading image…',
  imageError: 'Unable to load image.',
  binaryTitle: 'Binary file',
  binaryDescription: 'This file format cannot be displayed as text.',
};

const SAMPLE_PANEL_DIFF = `@@ -14,7 +14,9 @@ export function RightPanelHost() {
   const isOpen = shell.model.rightPanelOpen;
-  const width = 480;
+  const width = shell.model.rightPanelWidth;
+  const maximized = shell.model.rightPanelMaximized;
   return (
-    <aside className="border-l" style={{ width }}>
+    <aside data-maximized={maximized} className="border-l border-border/60" style={{ width }}>
       {children}
     </aside>
   );`;

const SAMPLE_ADDED_DIFF = `@@ -0,0 +1,5 @@
+export function formatElapsed(ms: number): string {
+  const seconds = Math.max(0, Math.round(ms / 1000));
+  if (seconds < 60) return \`\${seconds}s\`;
+  return \`\${Math.floor(seconds / 60)}m \${seconds % 60}s\`;
+}`;

const SAMPLE_DELETED_DIFF = `@@ -1,4 +0,0 @@
-export const LEGACY_FLAG = true;
-export function unusedHelper() {
-  return null;
-}`;

const SAMPLE_TEST_DIFF = `@@ -1,3 +1,5 @@
 import { describe, expect, it } from 'vitest';
+import { formatElapsed } from './elapsed';
 describe('elapsed', () => {
+  it('formats seconds', () => expect(formatElapsed(4200)).toBe('4s'));
 });`;

const SAMPLE_SVG_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="midnightblue"/><rect x="40" y="44" width="560" height="272" rx="16" fill="darkslateblue" stroke="lightsteelblue" stroke-width="2"/><circle cx="150" cy="180" r="54" fill="cornflowerblue"/><rect x="240" y="132" width="310" height="24" rx="6" fill="lavender"/><rect x="240" y="172" width="230" height="16" rx="6" fill="lightsteelblue"/><rect x="240" y="204" width="180" height="16" rx="6" fill="steelblue"/></svg>',
)}`;

export const LocalDiffUnifiedAndTree: Story = {
  render: () => (
    <div className="h-144 w-full max-w-5xl border border-border">
      <DiffSurface
        initialMode="unified"
        initialTreeOpen
        truncatedNotice="Showing tracked workspace edits for the active conversation."
        files={[
          {
            id: '1:0',
            path: 'apps/desktop/src/renderer/shell/views/right-panel-host.tsx',
            kind: 'update',
            diff: SAMPLE_PANEL_DIFF,
          },
          {
            id: '2:0',
            path: 'packages/ui/src/components/work-activity/elapsed.ts',
            kind: 'add',
            diff: SAMPLE_ADDED_DIFF,
          },
          {
            id: '3:0',
            path: 'packages/ui/src/components/work-activity/elapsed.test.ts',
            kind: 'update',
            diff: SAMPLE_TEST_DIFF,
          },
          {
            id: '4:0',
            path: 'packages/ui/src/legacy/deprecated-flags.ts',
            kind: 'delete',
            diff: SAMPLE_DELETED_DIFF,
          },
        ]}
        labels={DIFF_LABELS}
        onRefresh={() => {}}
        onCopyPath={() => {}}
        onOpenFile={() => {}}
      />
    </div>
  ),
};

export const LocalDiffSplitEmptyAndError: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="h-120 border border-border">
        <DiffSurface
          initialMode="split"
          files={[
            {
              id: '1:0',
              path: 'apps/desktop/src/renderer/shell/views/right-panel-host.tsx',
              kind: 'update',
              diff: SAMPLE_PANEL_DIFF,
            },
          ]}
          labels={DIFF_LABELS}
          onRefresh={() => {}}
          onCopyPath={() => {}}
          onOpenFile={() => {}}
        />
      </div>
      <div className="grid grid-rows-2 gap-4">
        <div className="h-58 border border-border">
          <DiffSurface files={[]} labels={DIFF_LABELS} onRefresh={() => {}} />
        </div>
        <div className="h-58 border border-border">
          <DiffSurface
            files={[]}
            error="Could not read local diff snapshot from daemon."
            labels={DIFF_LABELS}
            onRefresh={() => {}}
            onRetry={() => {}}
          />
        </div>
      </div>
    </div>
  ),
};

export const FilesTreeAndCodePreview: Story = {
  render: function RenderCodePreview() {
    const [activeFile, setActiveFile] = useState('packages/ui/src/workspace-diff/diff-surface.tsx');
    const [treeOpen, setTreeOpen] = useState(true);
    const [expanded, setExpanded] = useState<string[]>([
      'packages/ui',
      'packages/ui/src',
      'packages/ui/src/workspace-diff',
    ]);

    const tree = (
      <WorkspaceFileTree
        currentPath="packages/ui/src"
        folderTrail="packages/ui/src/workspace-diff"
        entries={[
          { name: 'workspace-diff', path: 'packages/ui/src/workspace-diff', kind: 'directory' },
          { name: 'workspace-files', path: 'packages/ui/src/workspace-files', kind: 'directory' },
          { name: 'README.md', path: 'packages/ui/src/README.md', kind: 'file' },
          { name: 'preview.png', path: 'packages/ui/src/preview.png', kind: 'file' },
          { name: 'index.ts', path: 'packages/ui/src/index.ts', kind: 'file' },
        ]}
        childrenByPath={{
          'packages/ui/src/workspace-diff': [
            {
              name: 'diff-surface.tsx',
              path: 'packages/ui/src/workspace-diff/diff-surface.tsx',
              kind: 'file',
            },
            {
              name: 'diff-file-card.tsx',
              path: 'packages/ui/src/workspace-diff/diff-file-card.tsx',
              kind: 'file',
            },
          ],
          'packages/ui/src/workspace-files': [
            {
              name: 'file-preview-surface.tsx',
              path: 'packages/ui/src/workspace-files/file-preview-surface.tsx',
              kind: 'file',
            },
          ],
        }}
        expandedPaths={expanded}
        activeFilePath={activeFile}
        labels={FILE_TREE_LABELS}
        onNavigateDirectory={() => {}}
        onToggleDirectory={(path) =>
          setExpanded((prev) =>
            prev.includes(path) ? prev.filter((item) => item !== path) : [...prev, path],
          )
        }
        onToggleAllDirectories={() =>
          setExpanded((prev) =>
            prev.length > 0
              ? []
              : ['packages/ui/src/workspace-diff', 'packages/ui/src/workspace-files'],
          )
        }
        allExpanded={expanded.length >= 2}
        onRefresh={() => {}}
        onOpenFile={setActiveFile}
        onOpenInEditor={() => {}}
      />
    );

    return (
      <div className="h-128 w-full max-w-5xl border border-border">
        <FilePreviewSurface
          path={activeFile}
          rootLabel="batonai"
          treeOpen={treeOpen}
          treeSlot={tree}
          onToggleTree={() => setTreeOpen((prev) => !prev)}
          onNavigateBreadcrumb={() => {}}
          onCopyPath={() => {}}
          content={{
            kind: 'text',
            path: activeFile,
            truncated: true,
            text: [
              "import { memo } from 'react';",
              "import { DiffFileCard } from './diff-file-card';",
              "import { DiffFileTreePane } from './diff-file-tree-pane';",
              '',
              'export const DiffSurface = memo(function DiffSurface(props: DiffSurfaceProps) {',
              '  const state = useDiffSurfaceState(props.files, props.initialMode, props.initialTreeOpen);',
              '  return (',
              '    <div data-slot="diff-surface" className="flex h-full min-h-0 flex-col bg-background">',
              '      <DiffSurfaceHeader fileCount={state.visibleFiles.length} />',
              '    </div>',
              '  );',
              '});',
            ].join('\n'),
          }}
          labels={FILE_PREVIEW_LABELS}
        />
      </div>
    );
  },
};

export const FilesMarkdownImageAndBinary: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="h-124 border border-border">
        <FilePreviewSurface
          path="docs/architecture/right-panel.md"
          rootLabel="batonai"
          content={{
            kind: 'text',
            path: 'docs/architecture/right-panel.md',
            text: [
              '# Right Panel Surfaces',
              '',
              'The workspace right panel hosts four core developer sub-surfaces:',
              '',
              '- **Local Diff** with unified & split views plus a right-side file tree',
              '- **Files** explorer with breadcrumbs, code viewer, markdown & image zoom',
              '- **Browser** preview chrome row and local server discovery',
              '- **Subtasks** live progress list and embedded side threads',
            ].join('\n'),
          }}
          labels={FILE_PREVIEW_LABELS}
          onCopyPath={() => {}}
        />
      </div>
      <div className="h-124 border border-border">
        <FilePreviewSurface
          path="assets/diagrams/architecture-preview.svg"
          rootLabel="batonai"
          content={{
            kind: 'image',
            path: 'assets/diagrams/architecture-preview.svg',
            url: SAMPLE_SVG_IMAGE,
          }}
          labels={FILE_PREVIEW_LABELS}
          onCopyPath={() => {}}
          onPreviewImage={() => {}}
        />
      </div>
      <div className="grid grid-rows-2 gap-4">
        <div className="h-60 border border-border">
          <FilePreviewSurface
            path="dist/baton-daemon.bin"
            rootLabel="batonai"
            content={{
              kind: 'binary',
              path: 'dist/baton-daemon.bin',
              name: 'baton-daemon.bin',
              sizeLabel: '14.2 MB',
            }}
            labels={FILE_PREVIEW_LABELS}
            onCopyPath={() => {}}
          />
        </div>
        <div className="h-60 border border-border">
          <FilePreviewSurface
            path="packages/ui/src/missing-file.ts"
            rootLabel="batonai"
            error="ENOENT: no such file or directory"
            labels={FILE_PREVIEW_LABELS}
            onCopyPath={() => {}}
            onRetry={() => {}}
          />
        </div>
      </div>
    </div>
  ),
};

export const WebPreviewChromeAndStates: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="flex h-120 flex-col border border-border bg-background">
        <PreviewChromeRow
          url="http://localhost:5173/workspace"
          loading
          showNavigation
          canGoBack
          canGoForward={false}
          labels={{
            urlPlaceholder: 'Search or enter URL',
            refresh: 'Refresh',
            stopLoading: 'Stop',
            openExternal: 'Open in system browser',
            back: 'Back',
            forward: 'Forward',
          }}
          onSubmitUrl={() => {}}
          onRefresh={() => {}}
          onStopLoading={() => {}}
          onBack={() => {}}
          onForward={() => {}}
          onOpenExternal={() => {}}
        />
        <PreviewEmptyState
          recentEntries={[
            {
              url: 'http://localhost:5173/workspace',
              title: 'BatonAI Dev App',
              visitedLabel: '2m ago',
            },
            {
              url: 'http://localhost:6006',
              title: 'Storybook UI Catalog',
              visitedLabel: '18m ago',
            },
          ]}
          presets={[
            {
              label: 'localhost:5173',
              url: 'http://localhost:5173',
              description: 'Vite dev server',
            },
            { label: 'localhost:3000', url: 'http://localhost:3000', description: 'API gateway' },
          ]}
          labels={{
            title: 'No preview yet',
            description: 'Select a live local server or type a URL above to open it here.',
            quickLaunch: 'Local servers',
            recentlyUsed: 'Recently used',
          }}
          onSelectUrl={() => {}}
          onRemoveRecent={() => {}}
        />
      </div>
      <div className="flex h-120 flex-col border border-border bg-background">
        <PreviewChromeRow
          url="http://localhost:4173"
          loading={false}
          showNavigation
          canGoBack
          canGoForward
          labels={{
            urlPlaceholder: 'Search or enter URL',
            refresh: 'Refresh',
            openExternal: 'Open in system browser',
            back: 'Back',
            forward: 'Forward',
          }}
          onSubmitUrl={() => {}}
          onRefresh={() => {}}
          onBack={() => {}}
          onForward={() => {}}
          onOpenExternal={() => {}}
        />
        <PreviewEmptyState
          error={{
            url: 'http://localhost:4173',
            code: 'ERR_CONNECTION_REFUSED',
            description: 'refused to connect.',
          }}
          labels={{
            title: 'No preview yet',
            description: '',
            quickLaunch: 'Local servers',
          }}
          onSelectUrl={() => {}}
          onReloadError={() => {}}
        />
      </div>
    </div>
  ),
};

export const SubtasksAndSideThreadChrome: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="h-136 border border-border">
        <SubtasksPanel
          tasks={[
            {
              taskId: 't-1',
              title: 'Audit diff surface parity',
              targetName: 'Claude',
              status: 'running',
              elapsedLabel: '18s',
              isOpenInPanel: true,
              preview: 'Checking DiffSurface header controls and split hunk alignment…',
            },
            {
              taskId: 't-2',
              title: 'Run desktop Vitest suite',
              targetName: 'Codex',
              status: 'waiting_approval',
              preview: 'Requesting permission to execute pnpm --filter @batonai/desktop test',
              pendingInteractionId: 'int-approve',
              pendingKind: 'approval',
              grantUsesCount: 2,
            },
            {
              taskId: 't-3',
              title: 'Verify arch-check boundaries',
              targetName: 'Antigravity',
              status: 'completed',
              elapsedLabel: '1m 12s',
              updatedAtLabel: '2m ago',
              preview: 'All module boundaries passed with 0 violations.',
            },
            {
              taskId: 't-4',
              title: 'Capture browser screenshot',
              targetName: 'Claude',
              status: 'failed',
              elapsedLabel: '4s',
              updatedAtLabel: '5m ago',
              preview: 'Navigation timed out waiting for localhost:5173',
            },
          ]}
          labels={{
            emptyTitle: 'No subagents yet',
            emptyDescription: 'Delegated subagent runs and approvals appear here.',
            approveOnce: 'Approve once',
            approveSession: 'Approve session',
            decline: 'Decline',
            grantUsesLabel: 'Granted',
          }}
          onSelectTask={() => {}}
          onApproveTask={() => {}}
          onDeclineTask={() => {}}
        />
      </div>
      <div className="h-136 border border-border">
        <SubtasksPanel
          tasks={[]}
          labels={{
            emptyTitle: 'No subagents yet',
            emptyDescription: 'Delegated subagent runs and approvals appear here.',
            approveOnce: 'Approve once',
            decline: 'Decline',
          }}
        />
      </div>
      <div className="flex h-136 flex-col gap-4">
        <div className="flex flex-1 flex-col border border-border bg-background">
          <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-border/60 bg-background pr-1.5 pl-2.5">
            <Button variant="ghost-muted" size="icon-xs" aria-label="Back to subagents">
              <ArrowLeft className="size-3.5" aria-hidden />
            </Button>
            <Bot className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <h2 className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
              Audit diff surface parity
            </h2>
            <span className="shrink-0 text-2xs text-info-foreground tabular-nums">
              Running · 18s
            </span>
            <Button variant="ghost-muted" size="icon-xs" aria-label="Open in main view">
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Button>
            <Button variant="ghost-muted" size="icon-xs" aria-label="Close">
              <X className="size-3.5" aria-hidden />
            </Button>
          </div>
          <div className="flex flex-1 items-center justify-center p-4 text-xs text-muted-foreground">
            Embedded subagent thread timeline
          </div>
        </div>
        <div className="flex flex-1 flex-col border border-border bg-background">
          <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border/60 bg-background pr-1.5 pl-3">
            <h2 className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
              Side chat: Diff parser edge cases
            </h2>
            <Button variant="ghost" size="xs">
              Add to chat
            </Button>
            <Button variant="ghost-muted" size="icon-xs" aria-label="Delete side chat">
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
            <Button variant="ghost-muted" size="icon-xs" aria-label="Close side chat">
              <X className="size-3.5" aria-hidden />
            </Button>
          </div>
          <div className="flex flex-1 items-center justify-center p-4 text-xs text-muted-foreground">
            Embedded side-chat timeline & composer
          </div>
        </div>
      </div>
    </div>
  ),
};
