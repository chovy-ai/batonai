import {
  SharedTooltipProvider,
  WorkspaceCommandPalette,
  type WorkspaceCommandPaletteProps,
  WorkspaceConnectionBadge,
  WorkspaceRightPanel,
} from '@batonai/ui/components';
import {
  FolderPlus,
  GitPullRequestArrow,
  MessageSquare,
  Monitor,
  Moon,
  Paintbrush,
  PanelLeft,
  PanelRight,
  SquarePen,
  Sun,
} from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = { title: 'Layout/WorkspaceLayout' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const LABELS = {
  subtasks: '子任务',
  diff: '改动',
  files: '文件',
  preview: '预览',
  terminal: '终端',
  close: '关闭',
  maximize: '最大化',
  restore: '还原',
  resize: '调整右侧面板宽度',
  placeholderTitle: '面板占位',
  placeholderDescription: '此面板在 P0 阶段保留外观。',
} as const;

const PALETTE_LABELS: NonNullable<WorkspaceCommandPaletteProps['labels']> = {
  placeholder: 'Search conversations, projects, or type > for commands…',
  commandModePlaceholder: 'Filter commands…',
  clear: 'Clear search',
  emptyTitle: 'No matching results',
  emptyDescription: 'Try another query or type > to browse commands.',
  commandModeEmptyTitle: 'No matching actions',
  commandModeEmptyDescription: 'Try another action keyword.',
  back: 'Back',
  navigate: 'Navigate',
  select: 'Select',
  close: 'Close',
  commandModeHint: 'Type > for commands',
};

const PALETTE_GROUPS: NonNullable<WorkspaceCommandPaletteProps['groups']> = [
  {
    id: 'actions',
    label: 'Actions',
    items: [
      {
        id: 'action:new',
        kind: 'action',
        title: 'New conversation',
        shortcut: '⌘N',
        icon: <SquarePen className="size-4" />,
      },
      {
        id: 'action:new-in',
        kind: 'submenu',
        title: 'New conversation in…',
        icon: <SquarePen className="size-4" />,
        submenuTitle: 'New conversation in…',
        submenuPlaceholder: 'Filter projects…',
        submenuGroups: [
          {
            id: 'projects',
            label: 'Projects',
            items: [
              {
                id: 'new-in:baton-core',
                kind: 'action',
                title: 'baton-ai',
                subtitle: 'Current',
                description: '/Users/dev/workspace/baton-ai',
                projectIconDataUrl: '',
              },
              {
                id: 'new-in:design-kit',
                kind: 'action',
                title: 'design-system',
                description: '/Users/dev/workspace/design-system',
                projectIconDataUrl: '',
              },
              {
                id: 'new-in:offline-remote',
                kind: 'action',
                title: 'prod-cluster-worker',
                description: 'Environment offline — reconnect to start a conversation',
                projectIconDataUrl: '',
                disabled: true,
              },
            ],
          },
        ],
      },
      {
        id: 'action:prs',
        kind: 'action',
        title: 'Open Pull requests',
        searchTerms: ['github', 'review'],
        icon: <GitPullRequestArrow className="size-4" />,
      },
      {
        id: 'action:add-project',
        kind: 'action',
        title: 'Add folder project',
        icon: <FolderPlus className="size-4" />,
      },
      {
        id: 'action:sidebar',
        kind: 'action',
        title: 'Toggle sidebar',
        shortcut: '⌘B',
        icon: <PanelLeft className="size-4" />,
      },
      {
        id: 'action:right-panel',
        kind: 'action',
        title: 'Toggle right panel',
        shortcut: '⌘⌥B',
        icon: <PanelRight className="size-4" />,
      },
      {
        id: 'action:theme',
        kind: 'submenu',
        title: 'Change theme',
        icon: <Paintbrush className="size-4" />,
        submenuTitle: 'Change theme',
        submenuPlaceholder: 'Select appearance…',
        submenuGroups: [
          {
            id: 'themes',
            label: 'Appearance',
            items: [
              {
                id: 'theme:system',
                kind: 'action',
                title: 'System',
                icon: <Monitor className="size-4" />,
              },
              {
                id: 'theme:light',
                kind: 'action',
                title: 'Light',
                icon: <Sun className="size-4" />,
              },
              {
                id: 'theme:dark',
                kind: 'action',
                title: 'Dark',
                selected: true,
                icon: <Moon className="size-4" />,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'recent',
    label: 'Recent conversations',
    items: [
      {
        id: 'conv:1',
        kind: 'conversation',
        title: 'Refactor OAuth token refresh middleware',
        subtitle: 'baton-ai',
        timestamp: '5m ago',
        projectIconDataUrl: '',
      },
      {
        id: 'conv:2',
        kind: 'conversation',
        title: 'Audit command palette keyboard navigation & focus trap',
        subtitle: 'design-system',
        timestamp: '2h ago',
        projectIconDataUrl: '',
      },
      {
        id: 'conv:3',
        kind: 'conversation',
        title: 'Investigate WebSocket reconnect backoff jitter',
        description: '/Users/dev/workspace/baton-ai',
        timestamp: '1d ago',
        archived: true,
        archivedLabel: 'Archived',
        icon: <MessageSquare className="size-4" />,
      },
    ],
  },
  {
    id: 'projects',
    label: 'Projects',
    items: [
      {
        id: 'project:baton',
        kind: 'project',
        title: 'baton-ai',
        description: '/Users/dev/workspace/baton-ai',
        projectIconDataUrl: '',
      },
      {
        id: 'project:design',
        kind: 'project',
        title: 'design-system',
        description: '/Users/dev/workspace/design-system',
        projectIconDataUrl: '',
      },
    ],
  },
];

export const RightPanel: Story = {
  render: function RenderRightPanel() {
    const [tab, setTab] = useState<'subtasks' | 'diff' | 'files' | 'preview' | 'terminal'>(
      'subtasks',
    );
    const [width, setWidth] = useState(480);
    const [maximized, setMaximized] = useState(false);
    return (
      <div className="flex h-96 border">
        <div className="flex flex-1 flex-col justify-between p-4">
          <p className="text-sm text-muted-foreground">主画布区域</p>
          <WorkspaceConnectionBadge status="connected" label="本地服务已连接" />
        </div>
        <WorkspaceRightPanel
          open
          activeTab={tab}
          width={width}
          maximized={maximized}
          labels={LABELS}
          onSelectTab={setTab}
          onClose={() => {}}
          onWidthChange={setWidth}
          onToggleMaximized={() => setMaximized((prev) => !prev)}
          subtasksContent={<p className="p-4 text-sm text-muted-foreground">暂无子任务</p>}
        />
      </div>
    );
  },
};

export const CommandPaletteRoot: Story = {
  render: () => (
    <div className="min-h-screen bg-background p-8">
      <WorkspaceCommandPalette
        open
        onOpenChange={() => {}}
        groups={PALETTE_GROUPS}
        labels={PALETTE_LABELS}
      />
    </div>
  ),
};

export const CommandPaletteFiltered: Story = {
  render: () => (
    <div className="min-h-screen bg-background p-8">
      <WorkspaceCommandPalette
        open
        onOpenChange={() => {}}
        groups={PALETTE_GROUPS}
        labels={PALETTE_LABELS}
        initialQuery="baton"
      />
    </div>
  ),
};

export const CommandPaletteSubview: Story = {
  render: () => (
    <div className="min-h-screen bg-background p-8">
      <WorkspaceCommandPalette
        open
        onOpenChange={() => {}}
        groups={PALETTE_GROUPS}
        labels={PALETTE_LABELS}
        initialSubmenuId="action:new-in"
      />
    </div>
  ),
};

export const CommandPaletteEmpty: Story = {
  render: () => (
    <div className="min-h-screen bg-background p-8">
      <WorkspaceCommandPalette
        open
        onOpenChange={() => {}}
        groups={PALETTE_GROUPS}
        labels={PALETTE_LABELS}
        initialQuery="zz-no-such-command"
      />
    </div>
  ),
};

export const ConnectionBadges: Story = {
  render: () => (
    <SharedTooltipProvider>
      <div className="flex min-h-80 items-center justify-center bg-background p-8">
        <div className="flex w-72 flex-col gap-1.5 rounded-xl border border-sidebar-border bg-sidebar p-3">
          <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Connection States</p>
          <WorkspaceConnectionBadge
            status="connected"
            label="Local daemon connected"
            tooltip="Connected to 127.0.0.1:4190 (latency 4 ms)"
          />
          <WorkspaceConnectionBadge
            status="connecting"
            label="Connecting to local daemon…"
            tooltip="Establishing RPC stream to local daemon"
          />
          <WorkspaceConnectionBadge
            status="reconnecting"
            label="Reconnecting (attempt 2)…"
            tooltip="Connection dropped. Retrying with exponential backoff."
          />
          <WorkspaceConnectionBadge
            status="disconnected"
            label="Local daemon disconnected"
            tooltip="Daemon process is stopped. Restart BatonAI to reconnect."
          />
          <WorkspaceConnectionBadge
            status="error"
            label="Authentication error"
            tooltip="Invalid daemon session token. Click Settings to re-authenticate."
          />
        </div>
      </div>
    </SharedTooltipProvider>
  ),
};
