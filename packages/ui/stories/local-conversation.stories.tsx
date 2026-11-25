import { usePersistCallback } from '@batonai/ui';
import {
  AppShell,
  Button,
  Collapsible,
  ConversationArchivedSection,
  ConversationComposer,
  ConversationLayout,
  ConversationListItem,
  ConversationSelection,
  ConversationSidebarSearch,
  ConversationSplitLayout,
  ConversationWelcome,
  ConversationWelcomeTray,
  DetailLayout,
  DiffViewer,
  IconRail,
  IconRailItem,
  ImagePreview,
  PageHeader,
  RunStatusIcon,
  Select,
  TabBar,
  Tooltip,
} from '@batonai/ui/components';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  ClaudeLogo,
  Ellipsis,
  Folder,
  FolderOpen,
  Inbox,
  ListFilter,
  MessageSquare,
  OpenAIBlossom,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Pencil,
  Pin,
  Search,
  Settings,
  SquareCheck,
} from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useRef, useState } from 'react';
import workspacePreview from '../browser/baselines/chromium/darwin/list-light-960.png';
import type { ConversationTurn } from './conversation/preview-conversation-types';
import { PreviewTranscript } from './conversation/preview-transcript';

const meta = { title: 'Components/Local Conversation', tags: ['catalog'] } satisfies Meta;
export default meta;

const sessions = [
  {
    id: 'desktop',
    title: '桌面布局调整',
    summary: '更新共享分栏布局和窄屏导航',
    section: '已完成',
  },
  { id: 'tests', title: '检查共享组件', summary: '运行页面布局回归用例', section: '进行中' },
  { id: 'history', title: '整理历史记录', summary: '归档上个版本的验收记录', section: '归档' },
];
const sections = ['已完成', '进行中', '归档'];

function LocalConversationExample({ workspace = false }: { workspace?: boolean }) {
  const [selected, select] = useState(sessions[0]);
  const [expanded, setExpanded] = useState<Readonly<Record<string, boolean>>>({});
  const [inspector, setInspector] = useState(false);
  const [text, setText] = useState('');
  const [quote, setQuote] = useState<string>();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [messages, setMessages] = useState<Record<string, string[]>>({});
  const open = usePersistCallback(() => setInspector((value) => !value));
  const back = usePersistCallback(() => select(undefined));
  const changeQuote = usePersistCallback((next?: string) => {
    setQuote(next);
    editorRef.current?.focus();
  });
  const removeQuote = usePersistCallback(() => changeQuote());
  const send = usePersistCallback(() => {
    const message = text.trim();
    if (selected && message) {
      setMessages((current) => ({
        ...current,
        [selected.id]: [...(current[selected.id] ?? []), message],
      }));
      setText('');
      setQuote(undefined);
    }
  });
  const turns = useMemo<ConversationTurn[]>(() => {
    if (!selected) {
      return [];
    }
    return [
      {
        id: selected.id,
        prompt: selected.summary,
        status: 'completed',
        parts: [{ id: 'reply', kind: 'reply', markdown: '共享分栏已更新。', final: true }],
      },
      ...(messages[selected.id] ?? []).map((prompt, index) => ({
        id: `${selected.id}-${index}`,
        prompt,
        status: 'completed' as const,
        parts: [],
      })),
    ];
  }, [messages, selected]);
  const submitAction = useMemo(
    () =>
      ({
        label: '发送消息',
        status: text.trim() ? 'ready' : 'disabled',
        onActivate: send,
      }) as const,
    [text],
  );
  const renderRow = (session: (typeof sessions)[number]) => (
    <ConversationListItem
      key={session.id}
      title={session.title}
      summary={session.summary}
      leading={<Bot aria-hidden="true" />}
      trailing={session.section === '进行中' ? <RunStatusIcon status="running" /> : undefined}
      selected={session === selected}
      onSelect={() => select(session)}
    />
  );
  return (
    <div
      className={
        workspace
          ? 'flex min-h-0 flex-1 overflow-hidden'
          : 'flex h-[min(46rem,80dvh)] overflow-hidden rounded-lg border border-border'
      }
    >
      <ConversationSplitLayout
        showDetail={Boolean(selected)}
        list={
          <div className="space-y-1 p-2">
            <h2 className="px-2 py-1 text-label font-medium">本机会话</h2>
            {sections.map((section) => {
              const rows = sessions.filter((session) => session.section === section);
              const open = expanded[section] ?? section === '已完成';
              return (
                <section key={section}>
                  <Collapsible
                    title={section}
                    summary={
                      <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
                        {rows.length}
                      </span>
                    }
                    appearance="plain"
                    open={open}
                    onOpenChange={(value) =>
                      setExpanded((current) => ({ ...current, [section]: value }))
                    }
                  >
                    {rows.map(renderRow)}
                  </Collapsible>
                  {!open && selected?.section === section && renderRow(selected)}
                </section>
              );
            })}
          </div>
        }
        detail={
          selected && (
            <DetailLayout
              bodyLayout="fill"
              inspectorTitle="资源"
              inspector={<p className="text-label">layout.tsx</p>}
              inspectorOpen={inspector}
              onInspectorOpenChange={setInspector}
              header={
                <PageHeader
                  title={selected.title}
                  leading={
                    <Button variant="ghost" size="icon-sm" aria-label="返回会话列表" onClick={back}>
                      <ArrowLeft aria-hidden="true" />
                    </Button>
                  }
                  actions={
                    <Button variant="ghost" size="icon-sm" aria-label="切换资源" onClick={open}>
                      <PanelRightOpen aria-hidden="true" />
                    </Button>
                  }
                />
              }
            >
              <ConversationLayout
                transcript={
                  <ConversationSelection onQuote={changeQuote}>
                    <PreviewTranscript turns={turns} />
                  </ConversationSelection>
                }
                composer={
                  <ConversationComposer
                    label="输入消息"
                    editorRef={editorRef}
                    value={text}
                    onValueChange={setText}
                    quote={quote}
                    quoteSource="Codex"
                    onRemoveQuote={removeQuote}
                    submitAction={submitAction}
                  />
                }
              />
            </DetailLayout>
          )
        }
      />
    </div>
  );
}

export const Conversation: StoryObj<typeof meta> = { render: () => <LocalConversationExample /> };

const welcomeDirectories = [
  { value: '/Users/alex/batonai', label: 'batonai' },
  { value: '/Users/alex/project-two', label: 'project-two' },
];
const welcomeTips = [
  { label: '指定工作区', prompt: '让 Agent 知道在哪里读文件、运行命令和理解代码' },
  { label: '善用任务', prompt: '把需求、约束和验收标准写进任务，Agent 更容易按目标推进' },
];

function WelcomeExample({
  workspace = false,
  minimal = false,
}: {
  workspace?: boolean;
  minimal?: boolean;
}) {
  const [cwd, setDirectory] = useState(welcomeDirectories[0]?.value);
  const [text, setText] = useState('');
  const send = usePersistCallback(() => setText(''));
  const submitAction = useMemo(
    () =>
      ({
        label: '发送消息',
        status: text.trim() ? 'ready' : 'disabled',
        onActivate: send,
      }) as const,
    [text],
  );
  return (
    <div
      className={
        workspace
          ? 'flex min-h-0 min-w-0 flex-1 flex-col'
          : 'flex h-[min(38rem,80dvh)] min-w-0 flex-col rounded-lg border border-border'
      }
    >
      <ConversationWelcome
        title="今天想做点什么？"
        composer={
          <ConversationComposer
            label="输入消息"
            placeholder="描述任务、粘贴路径，或输入 / 选择指令…"
            value={text}
            onValueChange={setText}
            submitAction={submitAction}
            accessory={
              <ConversationWelcomeTray
                directory={
                  <Select
                    aria-label="工作目录"
                    appearance="directory"
                    leadingIcon={<Folder size={15} aria-hidden="true" />}
                    options={welcomeDirectories}
                    value={cwd}
                    onValueChange={setDirectory}
                  />
                }
                tips={minimal ? [] : welcomeTips}
              />
            }
          />
        }
      />
    </div>
  );
}

export const Welcome: StoryObj<typeof meta> = { render: () => <WelcomeExample /> };

const searchShortcut = ['Mod', 'K'] as const;
const noop = () => {};

const workspaceCards = [
  {
    id: 'desktop',
    badge: 'BA',
    repo: 'chovy-ai/batonai',
    title: '重启本地 Desktop 进程',
    meta: 'codex/devin-ui-architecture',
    time: 'now',
    provider: 'claude' as const,
    pinned: true,
    unread: false,
    running: false,
  },
  {
    id: 'tests',
    badge: 'BA',
    repo: 'chovy-ai/batonai',
    title: '检查共享组件与多标签回归',
    meta: 'codex/delegation-design',
    time: '4h',
    provider: 'codex' as const,
    pinned: false,
    unread: true,
    running: true,
  },
  {
    id: 'history',
    badge: '',
    repo: '未分配项目',
    title: 'stream 断线重连压测',
    meta: '~/workspace/scratch',
    time: '7h',
    provider: 'codex' as const,
    pinned: false,
    unread: false,
    running: false,
  },
];

function WorkspaceExample() {
  const [view, setView] = useState<'new' | 'detail'>('new');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(288);
  const [query, setQuery] = useState('');
  const [archivedOpen, setArchivedOpen] = useState(false);
  const toggleSidebar = usePersistCallback(() => setSidebarOpen((open) => !open));
  const openNew = usePersistCallback(() => setView('new'));
  const openDetail = usePersistCallback(() => setView('detail'));
  const selectTab = usePersistCallback((id: string) => setView(id === 'new' ? 'new' : 'detail'));
  const history = useMemo(
    () => ({
      canGoBack: view === 'detail',
      canGoForward: view === 'new',
      onBack: openNew,
      onForward: openDetail,
    }),
    [view],
  );
  const tabs = useMemo(
    () => [
      { id: 'detail', title: '重启本地 Desktop 进程', icon: <MessageSquare /> },
      { id: 'new', title: '新对话', icon: <Pencil /> },
    ],
    [],
  );
  return (
    <AppShell
      titleBarInset="mac"
      rail={
        <IconRail footer={<IconRailItem label="设置" icon={<Settings />} onClick={noop} />}>
          <IconRailItem label="对话" icon={<MessageSquare />} active onClick={openNew} />
          <IconRailItem label="搜索" icon={<Search />} shortcut={searchShortcut} onClick={noop} />
          <IconRailItem label="收件箱" icon={<Inbox />} unreadCount={2} onClick={noop} />
          <IconRailItem label="任务" icon={<SquareCheck />} onClick={noop} />
          <IconRailItem label="智能体" icon={<Bot />} onClick={noop} />
          <IconRailItem label="技能" icon={<BookOpen />} onClick={noop} />
          <IconRailItem label="项目" icon={<Folder />} onClick={noop} />
        </IconRail>
      }
      topBar={
        <TabBar
          tabs={tabs}
          activeId={view}
          onSelect={selectTab}
          onClose={noop}
          onCloseOthers={noop}
          onNewTab={openNew}
          leading={
            <Tooltip side="bottom" content={sidebarOpen ? '收起对话栏' : '展开对话栏'}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={sidebarOpen ? '收起对话栏' : '展开对话栏'}
                aria-pressed={sidebarOpen}
                onClick={toggleSidebar}
              >
                {sidebarOpen ? (
                  <PanelLeftClose aria-hidden="true" />
                ) : (
                  <PanelLeftOpen aria-hidden="true" />
                )}
              </Button>
            </Tooltip>
          }
          history={history}
        />
      }
    >
      <ConversationSplitLayout
        showDetail
        listOpen={sidebarOpen}
        defaultListWidth={sidebarWidth}
        onListWidthChange={setSidebarWidth}
        list={
          <div className="flex h-full min-h-0 flex-col bg-sidebar">
            <ConversationSidebarSearch
              value={query}
              onValueChange={setQuery}
              actions={
                <>
                  <Button variant="ghost" size="icon-sm" aria-label="筛选" onClick={noop}>
                    <ListFilter aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="添加项目" onClick={noop}>
                    <FolderOpen aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="新建对话" onClick={openNew}>
                    <Pencil aria-hidden="true" />
                  </Button>
                </>
              }
            />
            <div className="baton-scrollbar flex min-h-0 flex-1 flex-col gap-0.5 overflow-auto p-1.5">
              {workspaceCards.map((card) => (
                <ConversationListItem
                  key={card.id}
                  title={card.title}
                  projectBadge={
                    card.badge ? (
                      <span
                        aria-hidden="true"
                        className="inline-grid size-4.5 place-items-center rounded-xs bg-info font-mono text-micro leading-none font-semibold text-info-foreground"
                      >
                        {card.badge}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="inline-block size-4.5 rounded-xs border border-dashed border-control opacity-70"
                      />
                    )
                  }
                  projectName={card.repo}
                  timestamp={card.time}
                  pinned={card.pinned}
                  unread={card.unread}
                  meta={card.meta}
                  provider={
                    <span
                      aria-hidden="true"
                      className={
                        card.running
                          ? 'flex items-center motion-safe:animate-pulse'
                          : 'flex items-center opacity-75'
                      }
                    >
                      {card.provider === 'codex' ? (
                        <OpenAIBlossom size={16} />
                      ) : (
                        <ClaudeLogo size={16} />
                      )}
                    </span>
                  }
                  selected={view === 'detail' && card.id === 'desktop'}
                  onSelect={openDetail}
                  actions={
                    <>
                      <Button variant="ghost" size="icon-xs" aria-label="置顶" onClick={noop}>
                        <Pin aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label="归档" onClick={noop}>
                        <Check aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label="更多" onClick={noop}>
                        <Ellipsis aria-hidden="true" />
                      </Button>
                    </>
                  }
                />
              ))}
            </div>
            <ConversationArchivedSection
              count={1}
              open={archivedOpen}
              onOpenChange={setArchivedOpen}
            >
              <ConversationListItem
                title="校准 Inter 字体与暗色蚀刻线"
                projectName="chovy-ai/batonai"
                timestamp="2d"
                meta="codex/tokens-v2"
                muted
                onSelect={openDetail}
              />
            </ConversationArchivedSection>
          </div>
        }
        detail={
          view === 'new' ? (
            <WelcomeExample workspace minimal />
          ) : (
            <DetailLayout bodyLayout="fill" header={<PageHeader title="重启本地 Desktop 进程" />}>
              <p className="p-4 text-body text-muted-foreground">共享分栏已更新。</p>
            </DetailLayout>
          )
        }
      />
    </AppShell>
  );
}

export const Workspace: StoryObj<typeof meta> = {
  name: '桌面工作区',
  tags: ['!catalog'],
  render: () => <WorkspaceExample />,
};

const examplePatch = [
  '--- a/src/renderer/startup.ts',
  '+++ b/src/renderer/startup.ts',
  '@@ -1,3 +1,4 @@',
  ' export async function start() {',
  '-  renderApplication();',
  '+  await registerServices();',
  '+  await renderApplication();',
  ' }',
].join('\n');

export const ResourcePreviews: StoryObj<typeof meta> = {
  render: () => (
    <div className="grid max-w-4xl gap-4">
      <DiffViewer patch={examplePatch} />
      <ImagePreview src={workspacePreview} name="会话列表预览" />
    </div>
  ),
};
