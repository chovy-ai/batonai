import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { SharedTooltipProvider } from '../src/components/shared-tooltip/shared-tooltip-provider';
import { SubtasksPanel } from '../src/components/work-activity/subtasks-panel';
import { DiffSurface } from '../src/components/workspace-diff/diff-surface';
import { FilePreviewSurface } from '../src/components/workspace-files/file-preview-surface';
import { WorkspaceFileTree } from '../src/components/workspace-files/workspace-file-tree';
import type {
  RightPanelCreateAction,
  RightPanelSurfaceTab,
  WorkspaceRightPanelLabels,
} from '../src/components/workspace-layout/right-panel-types';
import { WorkspaceRightPanel } from '../src/components/workspace-layout/workspace-right-panel';
import { PreviewChromeRow } from '../src/components/workspace-preview/preview-chrome-row';
import { PreviewEmptyState } from '../src/components/workspace-preview/preview-empty-state';

const meta = {
  title: 'Layout/RightPanelSurfaces',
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

const PANEL_LABELS: WorkspaceRightPanelLabels = {
  subtasks: 'Subtasks',
  diff: 'Diff',
  files: 'Files',
  preview: 'Browser',
  terminal: 'Terminal',
  close: 'Close right panel',
  maximize: 'Maximize right panel',
  restore: 'Restore right panel',
  resize: 'Resize right panel',
  placeholderTitle: 'Panel placeholder',
  placeholderDescription: 'No surface selected.',
  panelTitle: 'Workspace panel',
  addSurface: 'Add panel surface',
  addSurfaceTooltip: 'Add panel surface (⌘T)',
  emptyStateTitle: 'Open a surface',
  closeTab: 'Close tab',
  scrollTabsGroup: 'Scroll panel tabs',
  scrollTabsLeft: 'Scroll tabs left',
  scrollTabsRight: 'Scroll tabs right',
  maximizeTooltip: 'Maximize panel (⌘⌥E)',
  restoreTooltip: 'Restore panel size (⌘⌥E)',
  closeTooltip: 'Toggle right panel (⌘⌥B)',
  contextKeepOpen: 'Keep open',
};

const CREATE_ACTIONS: readonly RightPanelCreateAction[] = [
  { kind: 'subtasks', label: 'Subtasks', shortcut: 'U', available: true },
  {
    kind: 'side-chat',
    label: 'Side chat',
    description: 'Ask a side question while this thread keeps working.',
    shortcut: 'S',
    available: true,
  },
  { kind: 'files', label: 'Files', shortcut: 'F', available: true },
  { kind: 'diff', label: 'Diff', shortcut: 'D', available: true },
  { kind: 'preview', label: 'Browser', shortcut: 'B', available: true },
  {
    kind: 'terminal',
    label: 'Terminal',
    shortcut: 'T',
    available: false,
    disabledReason: 'Integrated terminal requires a local PTY backend.',
  },
];

const SAMPLE_DIFF = `@@ -12,6 +12,8 @@ export function PanelHost() {
   const open = shell.model.rightPanelOpen;
-  const width = 540;
+  const width = shell.model.rightPanelWidth;
+  const maximized = shell.model.rightPanelMaximized;
   return (
-    <aside style={{ width }}>
+    <aside data-maximized={maximized} style={{ width }}>
       {children}
     </aside>
   );
 }`;

export const EmptyStateLauncher: Story = {
  render: function RenderEmptyLauncher() {
    const [surfaces, setSurfaces] = useState<RightPanelSurfaceTab[]>([]);
    const [activeId, setActiveId] = useState<string | null>(null);
    return (
      <div className="flex h-120 border border-border">
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Main chat column
        </div>
        <WorkspaceRightPanel
          open
          width={480}
          labels={PANEL_LABELS}
          surfaces={surfaces}
          activeSurfaceId={activeId}
          createActions={CREATE_ACTIONS}
          onClose={() => {}}
          onWidthChange={() => {}}
          onToggleMaximized={() => {}}
          onActivateSurface={setActiveId}
          onCloseSurface={(id) => {
            setSurfaces((prev) => prev.filter((item) => item.id !== id));
            setActiveId(null);
          }}
          onCreateSurface={(kind) => {
            if (kind === 'terminal') {
              return;
            }
            const id =
              kind === 'preview' ? 'preview:1' : kind === 'side-chat' ? 'thread:side-1' : kind;
            const mappedKind = kind === 'side-chat' ? 'thread' : kind;
            setSurfaces((prev) =>
              prev.some((item) => item.id === id)
                ? prev
                : [...prev, { id, kind: mappedKind, title: kind }],
            );
            setActiveId(id);
          }}
        >
          <div className="p-4 text-xs text-muted-foreground">{`Active surface: ${activeId}`}</div>
        </WorkspaceRightPanel>
      </div>
    );
  },
};

export const MultiTabBarAndOverflow: Story = {
  render: function RenderMultiTabs() {
    const [surfaces, setSurfaces] = useState<RightPanelSurfaceTab[]>([
      { id: 'subtasks', kind: 'subtasks', title: 'Subtasks', status: 'waiting' },
      { id: 'diff', kind: 'diff', title: 'Diff' },
      { id: 'files', kind: 'files', title: 'Files' },
      {
        id: 'file:src/right-panel.tsx',
        kind: 'file',
        title: 'right-panel.tsx',
        path: 'src/right-panel.tsx',
        status: 'dirty',
        preview: true,
      },
      {
        id: 'thread:sub-1',
        kind: 'thread',
        threadKind: 'subtask',
        title: 'Refactor parser',
        status: 'running',
      },
      {
        id: 'thread:side-1',
        kind: 'thread',
        threadKind: 'side-chat',
        title: 'Quick question',
      },
      {
        id: 'preview:1',
        kind: 'preview',
        title: 'localhost:5173',
        tooltip: 'http://localhost:5173',
      },
    ]);
    const [activeId, setActiveId] = useState<string | null>('subtasks');
    const [maximized, setMaximized] = useState(false);

    return (
      <div className="flex h-112 border border-border">
        <div
          className={
            maximized
              ? 'hidden'
              : 'flex flex-1 items-center justify-center text-sm text-muted-foreground'
          }
        >
          Main chat column (hidden when maximized)
        </div>
        <WorkspaceRightPanel
          open
          width={520}
          maximized={maximized}
          labels={PANEL_LABELS}
          surfaces={surfaces}
          activeSurfaceId={activeId}
          createActions={CREATE_ACTIONS}
          onClose={() => {}}
          onWidthChange={() => {}}
          onToggleMaximized={() => setMaximized((prev) => !prev)}
          onActivateSurface={setActiveId}
          onCloseSurface={(id) => {
            setSurfaces((prev) => prev.filter((item) => item.id !== id));
            if (activeId === id) {
              setActiveId(surfaces[0]?.id ?? null);
            }
          }}
        >
          <div className="p-4 text-xs text-muted-foreground">{`Viewing tab: ${activeId}`}</div>
        </WorkspaceRightPanel>
      </div>
    );
  },
};

export const AddTabMenuOpen: Story = {
  render: function RenderAddTabMenuOpen() {
    const [surfaces, setSurfaces] = useState<RightPanelSurfaceTab[]>([
      { id: 'subtasks', kind: 'subtasks', title: 'Subtasks', status: 'waiting' },
      { id: 'diff', kind: 'diff', title: 'Diff' },
      { id: 'files', kind: 'files', title: 'Files' },
    ]);
    const [activeId, setActiveId] = useState<string | null>('diff');

    return (
      <div className="flex h-120 border border-border">
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Main chat column
        </div>
        <WorkspaceRightPanel
          open
          width={520}
          labels={PANEL_LABELS}
          surfaces={surfaces}
          activeSurfaceId={activeId}
          createActions={CREATE_ACTIONS}
          addMenuRequestId={1}
          onClose={() => {}}
          onWidthChange={() => {}}
          onToggleMaximized={() => {}}
          onActivateSurface={setActiveId}
          onCloseSurface={(id) => setSurfaces((prev) => prev.filter((item) => item.id !== id))}
          onCreateSurface={() => {}}
        >
          <div className="p-4 text-xs text-muted-foreground">{`Viewing tab: ${activeId}`}</div>
        </WorkspaceRightPanel>
      </div>
    );
  },
};

export const TabContextMenuOpen: Story = {
  render: function RenderTabContextMenuOpen() {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const [surfaces] = useState<RightPanelSurfaceTab[]>([
      { id: 'subtasks', kind: 'subtasks', title: 'Subtasks', status: 'waiting' },
      {
        id: 'file:src/right-panel.tsx',
        kind: 'file',
        title: 'right-panel.tsx',
        path: 'src/right-panel.tsx',
        status: 'dirty',
        preview: true,
      },
      { id: 'diff', kind: 'diff', title: 'Diff' },
      { id: 'preview:1', kind: 'preview', title: 'localhost:5173' },
    ]);
    const [activeId, setActiveId] = useState<string | null>('file:src/right-panel.tsx');

    useEffect(() => {
      const frame = window.requestAnimationFrame(() => {
        const target = hostRef.current?.querySelector<HTMLElement>(
          '[data-tab="file:src/right-panel.tsx"]',
        );
        if (!target) {
          return;
        }
        const rect = target.getBoundingClientRect();
        target.dispatchEvent(
          new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            clientX: Math.round(rect.left + 28),
            clientY: Math.round(rect.bottom + 4),
          }),
        );
      });
      return () => window.cancelAnimationFrame(frame);
    }, []);

    return (
      <div ref={hostRef} className="flex h-120 border border-border">
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Main chat column
        </div>
        <WorkspaceRightPanel
          open
          width={520}
          labels={PANEL_LABELS}
          surfaces={surfaces}
          activeSurfaceId={activeId}
          createActions={CREATE_ACTIONS}
          onClose={() => {}}
          onWidthChange={() => {}}
          onToggleMaximized={() => {}}
          onActivateSurface={setActiveId}
          onCloseSurface={() => {}}
          onContextAction={() => {}}
        >
          <div className="p-4 text-xs text-muted-foreground">{`Viewing tab: ${activeId}`}</div>
        </WorkspaceRightPanel>
      </div>
    );
  },
};

export const MaximizedPanel: Story = {
  render: function RenderMaximizedPanel() {
    const [activeId, setActiveId] = useState<string | null>('diff');
    const [maximized, setMaximized] = useState(true);
    const surfaces: readonly RightPanelSurfaceTab[] = [
      { id: 'subtasks', kind: 'subtasks', title: 'Subtasks', status: 'running' },
      { id: 'diff', kind: 'diff', title: 'Diff' },
      { id: 'files', kind: 'files', title: 'Files' },
      {
        id: 'file:src/right-panel.tsx',
        kind: 'file',
        title: 'right-panel.tsx',
        path: 'src/right-panel.tsx',
        status: 'dirty',
        preview: true,
      },
      { id: 'preview:1', kind: 'preview', title: 'localhost:5173' },
    ];

    return (
      <div className="flex h-120 border border-border">
        <div
          className={
            maximized
              ? 'hidden'
              : 'flex flex-1 items-center justify-center text-sm text-muted-foreground'
          }
        >
          Main chat column
        </div>
        <WorkspaceRightPanel
          open
          width={540}
          maximized={maximized}
          showTrafficLightInset
          labels={PANEL_LABELS}
          surfaces={surfaces}
          activeSurfaceId={activeId}
          createActions={CREATE_ACTIONS}
          onClose={() => {}}
          onWidthChange={() => {}}
          onToggleMaximized={() => setMaximized((prev) => !prev)}
          onActivateSurface={setActiveId}
          onCloseSurface={() => {}}
        >
          <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Maximized workspace panel</span>
            <span>No left border, full width, traffic-light inset applied when maximized.</span>
          </div>
        </WorkspaceRightPanel>
      </div>
    );
  },
};

export const NarrowMobileDrawer: Story = {
  render: function RenderNarrowDrawer() {
    const [open, setOpen] = useState(true);
    const [activeId, setActiveId] = useState<string | null>('subtasks');
    const surfaces: readonly RightPanelSurfaceTab[] = [
      { id: 'subtasks', kind: 'subtasks', title: 'Subtasks', status: 'waiting' },
      { id: 'diff', kind: 'diff', title: 'Diff' },
      { id: 'files', kind: 'files', title: 'Files' },
      { id: 'preview:1', kind: 'preview', title: 'localhost:5173' },
    ];

    return (
      <div className="flex h-136 w-full border border-border bg-background">
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
          <span>Main chat column (viewport &lt;= 980px uses right sheet drawer)</span>
          {!open ? (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded-md border border-border px-2.5 py-1 text-xs text-foreground"
            >
              Reopen drawer
            </button>
          ) : null}
        </div>
        <WorkspaceRightPanel
          open={open}
          width={520}
          labels={PANEL_LABELS}
          surfaces={surfaces}
          activeSurfaceId={activeId}
          createActions={CREATE_ACTIONS}
          onClose={() => setOpen(false)}
          onWidthChange={() => {}}
          onToggleMaximized={() => {}}
          onActivateSurface={setActiveId}
          onCloseSurface={() => {}}
        >
          <div className="p-4 text-xs text-muted-foreground">{`Drawer surface: ${activeId}`}</div>
        </WorkspaceRightPanel>
      </div>
    );
  },
};

export const SubtasksSurface: Story = {
  render: () => (
    <div className="h-128 w-112 border border-border">
      <SubtasksPanel
        tasks={[
          {
            taskId: 't-1',
            title: 'Inspect diff parser edge cases',
            targetName: 'codex',
            status: 'running',
            preview: 'Scanning unified diff hunk headers and CRLF handling…',
          },
          {
            taskId: 't-2',
            title: 'Run desktop Vitest suite',
            targetName: 'claude',
            status: 'waiting_approval',
            preview: 'Requesting approval to execute pnpm --filter @batonai/desktop test',
            pendingInteractionId: 'int-approve',
            pendingKind: 'approval',
            grantUsesCount: 2,
          },
          {
            taskId: 't-3',
            title: 'Confirm preview port default',
            targetName: 'claude',
            status: 'waiting_answer',
            preview: 'Which dev server port should be prioritized in quick launch?',
            pendingInteractionId: 'int-question',
            pendingKind: 'question',
            pendingQuestions: [
              {
                id: 'port',
                header: 'Default port',
                text: 'Choose the primary localhost preset:',
                options: [
                  { label: 'localhost:5173', description: 'Vite default dev server' },
                  { label: 'localhost:3000', description: 'Next / Node dev server' },
                ],
                multiSelect: false,
                allowOther: true,
                secret: false,
              },
            ],
          },
          {
            taskId: 't-4',
            title: 'Verify arch-check boundaries',
            targetName: 'claude',
            status: 'completed',
            preview: 'All module boundaries passed with 0 violations.',
          },
        ]}
        labels={{
          emptyTitle: 'No subtasks',
          emptyDescription: 'Delegated subtasks appear here.',
          approveOnce: 'Approve once',
          approveSession: 'Approve session',
          approveParentSession: 'Approve parent',
          decline: 'Decline',
          grantUsesLabel: 'Granted',
        }}
        onSelectTask={() => {}}
        onApproveTask={() => {}}
        onDeclineTask={() => {}}
        onAnswerQuestion={() => {}}
        onCancelQuestion={() => {}}
      />
    </div>
  ),
};

export const FilesAndPreviewSurface: Story = {
  render: function RenderFiles() {
    const [activeFile, setActiveFile] = useState('src/components/panel.tsx');
    const [treeOpen, setTreeOpen] = useState(true);
    const tree = (
      <WorkspaceFileTree
        currentPath="src"
        folderTrail="src/components"
        entries={[
          { name: 'components', path: 'src/components', kind: 'directory' },
          { name: 'README.md', path: 'src/README.md', kind: 'file' },
          { name: 'index.ts', path: 'src/index.ts', kind: 'file' },
        ]}
        childrenByPath={{
          'src/components': [{ name: 'panel.tsx', path: 'src/components/panel.tsx', kind: 'file' }],
        }}
        expandedPaths={['src/components']}
        activeFilePath={activeFile}
        labels={{
          rootLabel: 'Workspace',
          filterPlaceholder: 'Filter files…',
          openInEditor: 'Open in editor',
          emptyTitle: 'Empty',
          emptyDescription: 'No files found.',
          truncatedNotice: 'Listing truncated.',
          loading: 'Loading…',
        }}
        onNavigateDirectory={() => {}}
        onToggleDirectory={() => {}}
        onOpenFile={setActiveFile}
        onOpenInEditor={() => {}}
      />
    );

    return (
      <div className="h-112 w-full max-w-3xl border border-border">
        <FilePreviewSurface
          path={activeFile}
          rootLabel="Workspace"
          treeOpen={treeOpen}
          treeSlot={tree}
          onToggleTree={() => setTreeOpen((prev) => !prev)}
          onNavigateBreadcrumb={() => {}}
          onCopyPath={() => {}}
          content={
            activeFile.endsWith('.md')
              ? {
                  kind: 'text',
                  path: activeFile,
                  text: '# Right Panel\n\n- Dynamic multi-tab surfaces\n- **Files**, **Diff**, and **Web Preview**',
                }
              : {
                  kind: 'text',
                  path: activeFile,
                  truncated: true,
                  text: 'export function Panel() {\n  return <aside data-slot="right-panel" />;\n}\n',
                }
          }
          labels={{
            toggleTree: 'Toggle tree',
            wordWrap: 'Word wrap',
            copyPath: 'Copy path',
            copiedPath: 'Copied',
            previewMode: 'Preview',
            sourceMode: 'Source',
            truncatedBanner: 'File output was truncated due to size.',
            loading: 'Loading…',
            openLightbox: 'Open image preview',
          }}
        />
      </div>
    );
  },
};

export const SessionDiffUnifiedAndSplit: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="h-96 border border-border">
        <DiffSurface
          initialMode="unified"
          initialTreeOpen
          files={[
            {
              id: '1:0',
              path: 'apps/desktop/src/renderer/shell/views/app-shell.tsx',
              kind: 'update',
              diff: SAMPLE_DIFF,
            },
            {
              id: '2:0',
              path: 'packages/ui/src/hooks/use-panel-inline-size.ts',
              kind: 'add',
              diff: '@@ -0,0 +1,3 @@\n+export const RIGHT_PANEL_WIDTH_VAR = "--baton-right-panel-width";\n+export function usePanelInlineSize() {}\n',
            },
          ]}
          labels={{
            toggleFileTree: 'Toggle tree',
            unifiedLabel: 'Unified',
            splitLabel: 'Split',
            wordWrap: 'Word wrap',
            collapseAll: 'Collapse all',
            expandAll: 'Expand all',
            refresh: 'Refresh',
            copyPath: 'Copy path',
            copiedPath: 'Copied',
            openFile: 'Open file',
            loadingDiff: 'Loading…',
            emptyDiff: 'No diff.',
            emptyTitle: 'No session changes',
            emptyDescription: 'Agent edits appear here.',
          }}
          onRefresh={() => {}}
          onCopyPath={() => {}}
          onOpenFile={() => {}}
        />
      </div>
      <div className="h-96 border border-border">
        <DiffSurface
          initialMode="split"
          files={[
            {
              id: '1:0',
              path: 'apps/desktop/src/renderer/shell/views/app-shell.tsx',
              kind: 'update',
              diff: SAMPLE_DIFF,
            },
          ]}
          labels={{
            toggleFileTree: 'Toggle tree',
            unifiedLabel: 'Unified',
            splitLabel: 'Split',
            wordWrap: 'Word wrap',
            collapseAll: 'Collapse all',
            expandAll: 'Expand all',
            refresh: 'Refresh',
            copyPath: 'Copy path',
            copiedPath: 'Copied',
            openFile: 'Open file',
            loadingDiff: 'Loading…',
            emptyDiff: 'No diff.',
            emptyTitle: 'No session changes',
            emptyDescription: 'Agent edits appear here.',
          }}
          onRefresh={() => {}}
          onCopyPath={() => {}}
          onOpenFile={() => {}}
        />
      </div>
    </div>
  ),
};

export const WebPreviewChromeAndEmptyState: Story = {
  render: function RenderPreview() {
    const [url, setUrl] = useState('');
    return (
      <div className="flex h-96 w-128 flex-col border border-border bg-background">
        <PreviewChromeRow
          url={url}
          loading={false}
          labels={{
            urlPlaceholder: 'Enter URL or localhost address…',
            refresh: 'Reload',
            openExternal: 'Open in system browser',
          }}
          onSubmitUrl={setUrl}
          onRefresh={() => {}}
          onOpenExternal={() => {}}
        />
        {url ? (
          <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
            {`Embedded WebContentsView bound to ${url}`}
          </div>
        ) : (
          <PreviewEmptyState
            labels={{
              title: 'Web preview',
              description: 'Enter an http:// or https:// URL, or pick a local preset below.',
              quickLaunch: 'Local dev presets',
            }}
            onSelectUrl={setUrl}
          />
        )}
      </div>
    );
  },
};
