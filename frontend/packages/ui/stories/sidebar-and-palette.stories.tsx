import {
  Button,
  ConversationHeader,
  ConversationSidebarGroup,
  ConversationSidebarRow,
  ConversationSidebarShell,
  SharedTooltipProvider,
  SharedTooltipTrigger,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  StandalonePage,
  StandalonePageHeader,
  WorkspaceCommandPalette,
  type WorkspaceCommandPaletteProps,
} from '@batonai/ui/components';
import {
  ArrowLeft,
  ArrowRight,
  Command,
  FolderPlus,
  GitPullRequestArrow,
  MessageSquare,
  Monitor,
  Moon,
  Paintbrush,
  PanelLeft,
  SquarePen,
  Sun,
} from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = {
  title: 'Workspace/SidebarAndPalette',
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const SAMPLE_ICON_BLUE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="royalblue"/><text x="8" y="11.5" font-size="9.5" font-weight="700" fill="white" text-anchor="middle" font-family="sans-serif">B</text></svg>',
  );

const SAMPLE_ICON_EMERALD =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="seagreen"/><text x="8" y="11.5" font-size="9.5" font-weight="700" fill="white" text-anchor="middle" font-family="sans-serif">S</text></svg>',
  );

const PROJECTS = [
  { id: 'p1', title: 'BatonAI Core', iconDataUrl: SAMPLE_ICON_BLUE, pinned: true },
  { id: 'p2', title: 'Design System', iconDataUrl: SAMPLE_ICON_EMERALD },
  { id: 'p3', title: 'Daemon Engine' },
];

const SHELL_LABELS = {
  newConversation: '新对话',
  addProject: '添加文件夹项目',
  searchPlaceholder: '搜索对话',
  clearSearch: '清除搜索',
  filterProjects: '筛选项目',
  allProjects: '全部项目',
  searchProjectsPlaceholder: '筛选项目…',
  noProjectsFound: '未找到匹配项目',
  pinProject: '置顶项目',
  unpinProject: '取消置顶项目',
  multiSelectHint: '按住 Shift 点击可多选',
  dropFolderLabel: '拖放文件夹以添加项目',
  draftEmptyLabel: '新草稿',
  draftDiscardLabel: '丢弃草稿',
  searchEmptyLabel: '未找到匹配的对话',
  searchUntitledLabel: '未命名对话',
  searchArchivedLabel: '已归档',
};

const ROW_LABELS = {
  actions: '对话操作',
  pin: '置顶',
  unpin: '取消置顶',
  rename: '重命名',
  archive: '归档',
  restore: '取消归档',
  filterProject: '筛选此项目',
  copyPath: '复制工作目录',
  openInEditor: '在编辑器中打开',
  copyId: '复制对话 ID',
  fork: '创建分支对话',
  remove: '删除',
  untitled: '未命名对话',
  backgroundTasksCount: '2 个后台任务',
};

const FOLDER_MENU_LABELS = {
  newInProject: '在此项目新建对话',
  filterProject: '筛选此项目',
  pinProject: '置顶项目',
  unpinProject: '取消置顶项目',
  openInEditor: '在编辑器中打开',
  hideProject: '隐藏项目',
};

const PALETTE_LABELS = {
  placeholder: '搜索对话、项目或输入 > 运行命令…',
  commandModePlaceholder: '筛选命令…',
  emptyTitle: '无匹配结果',
  emptyDescription: '尝试输入其他关键词或输入 > 查看可用命令。',
  back: '返回',
  navigate: '导航',
  select: '选择',
  close: '关闭',
  commandModeHint: '输入 > 仅搜命令',
};

const PALETTE_GROUPS: NonNullable<WorkspaceCommandPaletteProps['groups']> = [
  {
    id: 'actions',
    label: '常用操作',
    items: [
      {
        id: 'action:new',
        kind: 'action',
        title: '新建对话',
        shortcut: '⌘N',
        icon: <SquarePen className="size-4" />,
      },
      {
        id: 'action:new-in',
        kind: 'submenu',
        title: '在项目中新建对话…',
        icon: <SquarePen className="size-4" />,
        submenuTitle: '选择项目',
        submenuGroups: [
          {
            id: 'projects',
            label: '项目',
            items: PROJECTS.map((p) => ({
              id: `new-in:${p.id}`,
              kind: 'action',
              title: p.title,
              projectIconDataUrl: p.iconDataUrl ?? '',
            })),
          },
        ],
      },
      {
        id: 'action:add-project',
        kind: 'action',
        title: '添加文件夹项目',
        icon: <FolderPlus className="size-4" />,
      },
      {
        id: 'action:sidebar',
        kind: 'action',
        title: '切换侧栏',
        shortcut: '⌘B',
        icon: <PanelLeft className="size-4" />,
      },
      {
        id: 'action:theme',
        kind: 'submenu',
        title: '切换主题',
        icon: <Paintbrush className="size-4" />,
        submenuTitle: '切换主题',
        submenuGroups: [
          {
            id: 'theme-options',
            label: '外观模式',
            items: [
              {
                id: 'theme:system',
                kind: 'action',
                title: '跟随系统',
                icon: <Monitor className="size-4" />,
              },
              {
                id: 'theme:light',
                kind: 'action',
                title: '浅色模式',
                icon: <Sun className="size-4" />,
              },
              {
                id: 'theme:dark',
                kind: 'action',
                title: '深色模式',
                icon: <Moon className="size-4" />,
                selected: true,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'recent',
    label: '最近对话',
    items: [
      {
        id: 'conv:1',
        kind: 'conversation',
        title: '重构侧栏拖拽与命令面板',
        description: 'BatonAI Core',
        timestamp: '3 分钟',
        projectIconDataUrl: SAMPLE_ICON_BLUE,
      },
      {
        id: 'conv:2',
        kind: 'conversation',
        title: '修复暗色模式玻璃态对比度',
        description: 'Design System',
        timestamp: '2 小时',
        projectIconDataUrl: SAMPLE_ICON_EMERALD,
      },
      {
        id: 'conv:3',
        kind: 'conversation',
        title: '早期归档会话记录',
        description: 'Daemon Engine',
        timestamp: '5 天',
        archived: true,
        archivedLabel: '已归档',
        icon: <MessageSquare className="size-4" />,
      },
    ],
  },
];

export const WindowChromeAndSidebarStates: Story = {
  render: () => {
    const [open, setOpen] = useState(true);
    const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
    const [showJumpHints, setShowJumpHints] = useState(false);

    return (
      <SharedTooltipProvider>
        <div className="h-[620px] w-full overflow-hidden rounded-xl border border-border">
          <SidebarProvider open={open} onOpenChange={setOpen} controlsLeftInset="84px">
            <SidebarTrigger floating tooltipLabel="切换侧栏 (⌘B)" />
            <Sidebar>
              <SidebarHeader withControlsInset>
                <div className="hidden shrink-0 items-center md:flex">
                  <SharedTooltipTrigger label="后退 (⌘[)" side="bottom">
                    <Button variant="ghost" size="icon-sm" aria-label="后退">
                      <ArrowLeft className="size-3.5" />
                    </Button>
                  </SharedTooltipTrigger>
                  <SharedTooltipTrigger label="前进 (⌘])" side="bottom" disabled>
                    <Button variant="ghost" size="icon-sm" aria-label="前进" disabled>
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </SharedTooltipTrigger>
                </div>
              </SidebarHeader>
              <SidebarContent>
                <ConversationSidebarShell
                  searchQuery=""
                  projects={PROJECTS}
                  selectedProjectIds={selectedProjects}
                  showJumpHints={showJumpHints}
                  drafts={[
                    {
                      draftId: 'd1',
                      projectTitle: 'BatonAI Core',
                      projectIconDataUrl: SAMPLE_ICON_BLUE,
                      preview: '补充单元测试并验证键盘快捷键',
                      active: false,
                      jumpIndex: 1,
                    },
                  ]}
                  labels={SHELL_LABELS}
                  onSearchChange={() => {}}
                  onSelectProjectFilter={(id, multi) => {
                    if (!id) {
                      setSelectedProjects([]);
                    } else if (multi) {
                      setSelectedProjects((prev) =>
                        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
                      );
                    } else {
                      setSelectedProjects([id]);
                    }
                  }}
                  onTogglePinProject={() => {}}
                  onAddProject={() => {}}
                  onNewConversation={() => {}}
                  onSelectDraft={() => {}}
                  onDiscardDraft={() => {}}
                >
                  <ConversationSidebarGroup
                    id="pinned"
                    label="已置顶"
                    count={1}
                    expanded
                    onToggle={() => {}}
                  >
                    <ConversationSidebarRow
                      id="c-pin"
                      title="全局命令面板设计对齐"
                      preview="已完成子菜单栈与快捷键"
                      timestamp="5 分钟"
                      projectTitle="BatonAI Core"
                      cwd="/Users/chovy/Desktop/baton-ai-workspace/batonai-t3-ui-port"
                      provider="claude"
                      status="ready"
                      active={false}
                      pinned
                      jumpIndex={2}
                      showJumpHints={showJumpHints}
                      labels={ROW_LABELS}
                      onSelect={() => {}}
                      onTogglePin={() => {}}
                      onToggleArchive={() => {}}
                      onRemove={() => {}}
                    />
                  </ConversationSidebarGroup>

                  <ConversationSidebarGroup
                    id="project:p1"
                    label="BatonAI Core"
                    count={9}
                    expanded
                    showFolderIcon
                    projectIconDataUrl={SAMPLE_ICON_BLUE}
                    hiddenCount={3}
                    showMoreLabel="再显示 3 条"
                    showLessLabel="收起"
                    addLabel="在此项目新建对话"
                    folderMenuLabels={FOLDER_MENU_LABELS}
                    onToggle={() => {}}
                    onAdd={() => {}}
                    onShowMore={() => {}}
                  >
                    <ConversationSidebarRow
                      id="c-run"
                      title="实时运行中的任务"
                      preview="正在执行类型检查…"
                      runningDuration="1 分 24 秒"
                      projectTitle="BatonAI Core"
                      cwd="/Users/chovy/Desktop/baton-ai-workspace/batonai-t3-ui-port"
                      provider="codex"
                      backgroundTasks={2}
                      status="running"
                      active
                      jumpIndex={3}
                      showJumpHints={showJumpHints}
                      labels={ROW_LABELS}
                      onSelect={() => {}}
                      onTogglePin={() => {}}
                      onToggleArchive={() => {}}
                      onRemove={() => {}}
                    />
                    <ConversationSidebarRow
                      id="c-wait"
                      title="等待权限审批的操作"
                      preview="请求执行 pnpm test"
                      timestamp="刚刚"
                      provider="claude"
                      status="waiting"
                      active={false}
                      jumpIndex={4}
                      showJumpHints={showJumpHints}
                      labels={ROW_LABELS}
                      onSelect={() => {}}
                      onToggleArchive={() => {}}
                    />
                    <ConversationSidebarRow
                      id="c-unread"
                      title="已完成的未读结果"
                      preview="全部 42 个用例通过"
                      timestamp="12 分钟"
                      provider="antigravity"
                      status="unread"
                      active={false}
                      jumpIndex={5}
                      showJumpHints={showJumpHints}
                      labels={ROW_LABELS}
                      onSelect={() => {}}
                      onToggleArchive={() => {}}
                    />
                  </ConversationSidebarGroup>

                  <ConversationSidebarGroup
                    id="project:p2"
                    label="Design System"
                    count={4}
                    expanded={false}
                    showFolderIcon
                    projectIconDataUrl={SAMPLE_ICON_EMERALD}
                    folderStatusDot="waiting"
                    addLabel="在此项目新建对话"
                    onToggle={() => {}}
                    onAdd={() => {}}
                  >
                    <div />
                  </ConversationSidebarGroup>

                  <ConversationSidebarGroup
                    id="project:p3"
                    label="Daemon Engine"
                    count={2}
                    expanded={false}
                    showFolderIcon
                    folderStatusDot="running"
                    addLabel="在此项目新建对话"
                    onToggle={() => {}}
                    onAdd={() => {}}
                  >
                    <div />
                  </ConversationSidebarGroup>

                  <ConversationSidebarGroup
                    id="archived"
                    variant="shelf"
                    label="已归档"
                    count={35}
                    expanded={false}
                    onToggle={() => {}}
                    className="mt-auto pt-2"
                  >
                    <div />
                  </ConversationSidebarGroup>
                </ConversationSidebarShell>
              </SidebarContent>
              <SidebarFooter>
                <SidebarMenu className="flex-row items-center">
                  <SidebarMenuItem className="shrink-0">
                    <SharedTooltipTrigger label="Pull requests" side="top">
                      <SidebarMenuButton size="icon" aria-label="Pull requests">
                        <GitPullRequestArrow className="size-4" />
                      </SidebarMenuButton>
                    </SharedTooltipTrigger>
                  </SidebarMenuItem>
                  <SidebarMenuItem className="shrink-0">
                    <SharedTooltipTrigger label="命令面板 (⌘K)" side="top">
                      <SidebarMenuButton size="icon" aria-label="打开命令面板">
                        <Command className="size-4" />
                      </SidebarMenuButton>
                    </SharedTooltipTrigger>
                  </SidebarMenuItem>
                  <SidebarMenuItem className="shrink-0">
                    <SharedTooltipTrigger label="切换明暗主题" side="top">
                      <SidebarMenuButton size="icon" aria-label="切换明暗主题">
                        <Moon className="size-4" />
                      </SidebarMenuButton>
                    </SharedTooltipTrigger>
                  </SidebarMenuItem>
                  <SidebarMenuItem className="ml-auto shrink-0">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => setShowJumpHints((prev) => !prev)}
                    >
                      {showJumpHints ? '隐藏 1–9 提示' : '显示 1–9 提示'}
                    </Button>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarFooter>
              <SidebarRail />
            </Sidebar>
            <SidebarInset>
              <ConversationHeader
                projectTitle="BatonAI Core"
                title="实时运行中的任务"
                canMutate
                detailsOpen={false}
                rightPanelOpen={false}
                labels={{
                  untitled: '未命名对话',
                  actions: '对话操作',
                  rename: '重命名',
                  fork: '创建分支对话',
                  compact: '压缩上下文',
                  toggleDetails: '切换详情',
                  toggleRightPanel: '切换右侧面板',
                }}
                onRename={() => {}}
                onFork={() => {}}
                onCompact={() => {}}
                onToggleDetails={() => {}}
                onToggleRightPanel={() => {}}
              />
              <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                点击左上角按钮折叠侧栏，验证红绿灯安全留白与左边缘拉出把手
              </div>
            </SidebarInset>
          </SidebarProvider>
        </div>
      </SharedTooltipProvider>
    );
  },
};

export const CollapsedSidebarWithTrafficLightInset: Story = {
  render: () => {
    const [open, setOpen] = useState(false);

    return (
      <SharedTooltipProvider>
        <div className="h-[520px] w-full overflow-hidden rounded-xl border border-border">
          <SidebarProvider open={open} onOpenChange={setOpen} controlsLeftInset="84px">
            <SidebarTrigger floating tooltipLabel="切换侧栏 (⌘B)" />
            <Sidebar>
              <SidebarHeader withControlsInset>
                <div className="hidden shrink-0 items-center md:flex">
                  <Button variant="ghost" size="icon-sm" aria-label="后退">
                    <ArrowLeft className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="前进" disabled>
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              </SidebarHeader>
              <SidebarContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton isActive>实时运行中的任务</SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton>全局命令面板设计对齐</SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarContent>
              <SidebarFooter>
                <SidebarMenu className="flex-row items-center">
                  <SidebarMenuItem className="shrink-0">
                    <SidebarMenuButton size="icon" aria-label="Pull requests">
                      <GitPullRequestArrow className="size-4" />
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem className="shrink-0">
                    <SidebarMenuButton size="icon" aria-label="打开命令面板">
                      <Command className="size-4" />
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarFooter>
              <SidebarRail />
            </Sidebar>
            <SidebarInset>
              <ConversationHeader
                projectTitle="BatonAI Core"
                title="折叠态顶部留白与红绿灯让位校验"
                canMutate
                detailsOpen={false}
                rightPanelOpen={false}
                labels={{
                  untitled: '未命名对话',
                  actions: '对话操作',
                  rename: '重命名',
                  fork: '创建分支对话',
                  compact: '压缩上下文',
                  toggleDetails: '切换详情',
                  toggleRightPanel: '切换右侧面板',
                }}
                onRename={() => {}}
                onFork={() => {}}
                onCompact={() => {}}
                onToggleDetails={() => {}}
                onToggleRightPanel={() => {}}
              />
              <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-sm text-muted-foreground">
                <p>侧栏折叠后，标题栏自动向右让出红绿灯与浮动切换按钮空间。</p>
                <p className="text-xs">将鼠标移至左边缘中部可显示并拖出侧栏恢复把手。</p>
              </div>
            </SidebarInset>
          </SidebarProvider>
        </div>
      </SharedTooltipProvider>
    );
  },
};

export const StandalonePageHeaderCard: Story = {
  render: () => (
    <div className="h-[520px] w-full overflow-hidden rounded-xl border border-border">
      <StandalonePage withDragRegion>
        <div className="flex flex-col items-start break-words" role="alert">
          <StandalonePageHeader
            brand="BatonAI"
            context="启动任务：连接本地守护进程"
            title="BatonAI 启动失败"
            description="错误详情和调用栈已输出到开发者工具控制台（视图 › 切换开发者工具）。"
          />
          <p className="mt-4 w-full rounded-lg border border-error/32 bg-error-surface px-3 py-2 font-mono text-xs text-error-foreground">
            Error: connect ECONNREFUSED 127.0.0.1:41932
          </p>
          <div className="mt-6 flex items-center gap-2">
            <Button size="sm">重试</Button>
            <Button size="sm" variant="ghost">
              查看日志
            </Button>
          </div>
        </div>
      </StandalonePage>
    </div>
  ),
};

export const SearchResultsAndFolderDrop: Story = {
  render: () => (
    <SharedTooltipProvider>
      <div className="grid grid-cols-2 gap-6">
        <div className="flex h-[420px] w-72 flex-col rounded-xl border border-border bg-sidebar p-2">
          <ConversationSidebarShell
            searchQuery="命令"
            projects={PROJECTS}
            selectedProjectIds={['p1', 'p2']}
            searchResults={[
              {
                id: 's1',
                title: '全局命令面板与快捷键重构',
                projectTitle: 'BatonAI Core',
                projectIconDataUrl: SAMPLE_ICON_BLUE,
                matchLabel: '预览：',
                matchSnippet: '支持输入 > 进入纯命令检索模式',
                timestamp: '4 分钟',
                active: true,
              },
              {
                id: 's2',
                title: '旧版命令注册表清理',
                projectTitle: 'Daemon Engine',
                matchLabel: '目录：',
                matchSnippet: '/workspace/packages/command-registry',
                timestamp: '3 天',
                archived: true,
              },
            ]}
            labels={SHELL_LABELS}
            onSearchChange={() => {}}
            onSelectSearchResult={() => {}}
            onSelectProjectFilter={() => {}}
            onAddProject={() => {}}
            onNewConversation={() => {}}
          >
            <div />
          </ConversationSidebarShell>
        </div>

        <div className="flex h-[420px] w-72 flex-col rounded-xl border border-border bg-sidebar p-2">
          <ConversationSidebarShell
            searchQuery=""
            projects={PROJECTS}
            forceFolderDropOverlay
            labels={SHELL_LABELS}
            onSearchChange={() => {}}
            onSelectProjectFilter={() => {}}
            onAddProject={() => {}}
            onNewConversation={() => {}}
          >
            <div />
          </ConversationSidebarShell>
        </div>
      </div>
    </SharedTooltipProvider>
  ),
};

export const CommandPaletteDefault: Story = {
  render: () => (
    <WorkspaceCommandPalette
      open
      onOpenChange={() => {}}
      groups={PALETTE_GROUPS}
      labels={PALETTE_LABELS}
    />
  ),
};

export const CommandPaletteCommandMode: Story = {
  render: () => (
    <WorkspaceCommandPalette
      open
      onOpenChange={() => {}}
      groups={PALETTE_GROUPS}
      labels={PALETTE_LABELS}
      initialQuery="> 切换"
    />
  ),
};

export const CommandPaletteThemeSubmenu: Story = {
  render: () => (
    <WorkspaceCommandPalette
      open
      onOpenChange={() => {}}
      groups={PALETTE_GROUPS}
      labels={PALETTE_LABELS}
      initialSubmenuId="action:theme"
    />
  ),
};
