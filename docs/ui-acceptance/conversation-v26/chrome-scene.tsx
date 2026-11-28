import {
  AppShell,
  Button,
  ConversationArchivedSection,
  ConversationListItem,
  ConversationSidebarHeader,
  IconRail,
  IconRailItem,
  ProjectIcon,
  TabBar,
} from '@batonai/ui/components';
import {
  BookOpen,
  Bot,
  ChevronRight,
  CircleCheck,
  ClaudeLogo,
  Inbox,
  LoaderCircle,
  MessageSquare,
  OpenAIBlossom,
  PanelLeft,
  Pencil,
  Search,
  Settings,
  SquareKanban,
} from '@batonai/ui/icons';
import { type ReactNode, useState } from 'react';
import { ConversationListToolbarActions } from '../../../packages/features/agent-conversation/src/views/list/conversation-list-toolbar';

const noop = () => undefined;
const entries = [
  ['Conversations', MessageSquare],
  ['Search', Search],
  ['Inbox', Inbox],
  ['Tasks', SquareKanban],
  ['Agents', Bot],
  ['Skills', BookOpen],
] as const;
const tabs = [
  { id: 'new', title: 'New chat', icon: <Pencil /> },
  { id: 'restart', title: 'Restart Desktop app', icon: <MessageSquare /> },
];
const welcomeRows = [
  {
    title: 'Align Devin desktop layout',
    project: 'chovy-ai/batonai',
    monogram: 'BA',
    time: 'now',
    done: true,
  },
  {
    title: 'Restart Desktop app process',
    project: 'chovy-ai/batonai',
    monogram: 'BA',
    time: '6m',
    pinned: true,
  },
  { title: 'Debug local app & daemon sync', project: 'chovy-multica', monogram: 'CM', time: '28m' },
  { title: 'Stream reconnect stress test', project: 'Unassigned', monogram: '', time: '7h' },
];
const history = { canGoBack: true, canGoForward: false, onBack: noop, onForward: noop };

export function ChromeScene({
  children,
  variant = 'welcome',
  height = 'viewport',
}: {
  children?: ReactNode;
  variant?: string;
  height?: 'viewport' | 'container';
}) {
  const active = variant !== 'welcome';
  const rows = !active
    ? welcomeRows
    : variant === 'three-pane'
      ? [
          {
            title: 'Align 3-pane header & panel',
            project: 'chovy-ai/batonai',
            monogram: 'BA',
            time: 'Done',
            done: true,
          },
          {
            title: 'Refactor composer state panels',
            project: 'chovy-ai/batonai',
            monogram: 'BA',
            time: '6m',
          },
          {
            title: 'Verify dark border contrast',
            project: 'chovy-multica',
            monogram: 'CM',
            time: '28m',
          },
        ]
      : [
          {
            title: 'Align workspace & queue',
            project: 'new-multica',
            monogram: 'NM',
            time: 'Running 4m',
          },
          {
            title: 'Refactor composer quota ring',
            project: 'batonai',
            monogram: 'BA',
            time: '12m',
          },
          {
            title: 'Compare kanban card tokens',
            project: 'chovy-multica',
            monogram: 'CM',
            time: '2h',
          },
        ];
  const activeTabs = active
    ? [
        {
          id: 'new',
          title: variant === 'three-pane' ? 'Align 3-pane workspace' : 'Align workspace…',
          icon: <MessageSquare />,
        },
        variant === 'three-pane'
          ? { id: 'new-chat', title: 'New chat', icon: <Pencil /> }
          : { id: 'agents', title: 'Agents', icon: <Bot /> },
      ]
    : tabs;
  const [archived, setArchived] = useState(false);
  return (
    <AppShell
      height={height}
      titleBarInset="mac"
      rail={
        <IconRail footer={<IconRailItem label="Settings" icon={<Settings />} />}>
          {entries.map(([label, Icon], index) => (
            <IconRailItem key={label} label={label} icon={<Icon />} active={index === 0} />
          ))}
        </IconRail>
      }
      topBar={
        <TabBar
          tabs={activeTabs}
          activeId="new"
          onSelect={noop}
          onClose={noop}
          onCloseOthers={noop}
          onNewTab={noop}
          history={history}
          leading={
            <Button variant="subtle" size="icon-sm" aria-label="Toggle sidebar">
              <PanelLeft />
            </Button>
          }
        />
      }
    >
      <div className="flex size-full min-h-0">
        <aside
          style={{ width: 276 }}
          className="flex h-full w-[276px] shrink-0 flex-col bg-background ring-shadow-divider"
        >
          <ConversationSidebarHeader
            onNewConversation={noop}
            actions={
              <ConversationListToolbarActions
                sortMode="updated"
                filterMode="all"
                groupMode="status"
                hiddenProjects={[]}
                onSortModeChange={noop}
                onFilterModeChange={noop}
                onGroupModeChange={noop}
                onAddProject={noop}
                onOpenImport={noop}
                onRestoreProject={noop}
              />
            }
          />
          <div className="grid gap-1.5 px-1.5">
            {rows.map((row, index) => (
              <ConversationListItem
                key={row.title}
                title={row.title}
                projectName={row.project}
                projectBadge={
                  <ProjectIcon
                    monogram={row.monogram}
                    colorKey={index === 2 ? 'project-0' : 'project-1'}
                    isDefault={!row.monogram}
                    size="md"
                  />
                }
                timestamp={row.time}
                pinned={'pinned' in row && row.pinned}
                selected={active && index === 0}
                onSelect={noop}
                statusBadge={
                  'done' in row && row.done ? (
                    <span className="flex items-center gap-1 font-sans font-medium text-success-foreground">
                      <CircleCheck size={14} />
                      Done
                    </span>
                  ) : active && index === 0 && variant !== 'three-pane' ? (
                    <span className="flex items-center gap-1 font-sans font-medium text-info-foreground">
                      <LoaderCircle size={14} />
                      Running 4m
                    </span>
                  ) : undefined
                }
                meta={
                  index === 3
                    ? '~/workspace/scratch'
                    : index === 2
                      ? '~/Desktop/chovy-multica'
                      : '~/Desktop/new-multica'
                }
                provider={index < 2 ? <ClaudeLogo size={16} /> : <OpenAIBlossom size={16} />}
              />
            ))}
          </div>
          <div className="mt-auto">
            {active && (
              <div className="flex h-10 items-center justify-between px-4 text-caption font-medium text-muted-foreground">
                <span>In progress</span>
                <ChevronRight size={14} />
              </div>
            )}
            <ConversationArchivedSection
              docked
              count={136}
              open={archived}
              onOpenChange={setArchived}
            >
              {rows.map((row) => (
                <ConversationListItem
                  key={row.title}
                  muted
                  title={row.title}
                  timestamp="2d"
                  projectBadge={<ProjectIcon monogram="BA" />}
                  onSelect={noop}
                />
              ))}
            </ConversationArchivedSection>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1">{children}</div>
      </div>
    </AppShell>
  );
}
