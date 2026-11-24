import { usePersistCallback } from '@batonai/ui';
import {
  AppShell,
  Button,
  Collapsible,
  ConversationComposer,
  ConversationLayout,
  ConversationListItem,
  ConversationSelection,
  ConversationSplitLayout,
  ConversationWelcome,
  ConversationWelcomeSuggestions,
  ConversationWelcomeTray,
  conversationProviderIcons,
  DetailLayout,
  DiffViewer,
  IconRail,
  IconRailItem,
  ImagePreview,
  PageHeader,
  RunStatusIcon,
  Select,
  TabBar,
} from '@batonai/ui/components';
import { ArrowLeft, Bot, Folder, MessageSquare, PanelRightOpen, Plus } from '@batonai/ui/icons';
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

const welcomeProviders = [
  { value: 'codex', label: 'Codex', icon: conversationProviderIcons.codex },
  { value: 'claude', label: 'Claude Code', icon: conversationProviderIcons.claude },
];

const welcomeDirectories = [
  { value: '/Users/alex/batonai', label: 'batonai' },
  { value: '/Users/alex/project-two', label: 'project-two' },
];
const welcomeTips = [
  { label: '指定工作区', prompt: '让 Agent 知道在哪里读文件、运行命令和理解代码' },
  { label: '善用任务', prompt: '把需求、约束和验收标准写进任务，Agent 更容易按目标推进' },
];
const welcomePrompts = [
  { icon: 'github', label: '克隆 GitHub 仓库', prompt: '帮我克隆 GitHub 仓库 { 仓库地址 }' },
  { icon: 'breakdown', label: '任务拆解', prompt: '帮我拆解任务，任务主题 { 请输入 }' },
  { icon: 'review', label: '质量审查', prompt: '审查 { @agent 会话 } 的产物质量' },
  { icon: 'interaction', label: 'Agent 互动', prompt: '让 { @agent } 和 { @agent } 一起协作' },
] as const;

function WelcomeExample({ workspace = false }: { workspace?: boolean }) {
  const [provider, setProvider] = useState('codex');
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
        provider={provider}
        providers={welcomeProviders}
        onProviderChange={setProvider}
        composer={
          <ConversationComposer
            label="输入消息"
            placeholder="描述任务，或选择一个快捷提示…"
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
                tips={welcomeTips}
              />
            }
          />
        }
        suggestions={<ConversationWelcomeSuggestions items={welcomePrompts} onSelect={setText} />}
      />
    </div>
  );
}

export const Welcome: StoryObj<typeof meta> = { render: () => <WelcomeExample /> };

const workspaceTabs = [
  { id: 'new', title: '新对话', icon: <Plus />, closable: false },
  { id: 'conversations', title: '对话', icon: <MessageSquare />, closable: false },
];
const newShortcut = ['Mod', 'T'] as const;
const ignore = () => {};

function WorkspaceExample() {
  const [activeId, setActiveId] = useState('new');
  const openNew = usePersistCallback(() => setActiveId('new'));
  const openConversations = usePersistCallback(() => setActiveId('conversations'));
  return (
    <AppShell
      titleBarInset="mac"
      rail={
        <IconRail>
          <IconRailItem
            label="新对话"
            icon={<Plus />}
            active={activeId === 'new'}
            shortcut={newShortcut}
            onClick={openNew}
          />
          <IconRailItem
            label="对话"
            icon={<MessageSquare />}
            active={activeId === 'conversations'}
            onClick={openConversations}
          />
        </IconRail>
      }
      tabBar={
        <TabBar
          tabs={workspaceTabs}
          activeId={activeId}
          onSelect={setActiveId}
          onClose={ignore}
          onCloseOthers={ignore}
        />
      }
    >
      <div className={activeId === 'new' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <WelcomeExample workspace />
      </div>
      <div className={activeId === 'conversations' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <LocalConversationExample workspace />
      </div>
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
