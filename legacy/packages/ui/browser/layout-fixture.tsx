import {
  AppShell,
  DetailLayout,
  IconRail,
  IconRailItem,
  PageHeader,
  PropertyList,
  PropertyRow,
  ScrollArea,
  ShellTopBar,
  TabBar,
  Table,
  TableCell,
  TableHead,
  TableRow,
} from '@batonai/ui/components';
import { MessageSquare, Settings, SquareCheck } from '@batonai/ui/icons';
import { useState } from 'react';

const tabs = [
  { id: 'tasks', title: '全部任务', icon: <SquareCheck /> },
  { id: 'conversation', title: '发布讨论', icon: <MessageSquare /> },
  { id: 'preview', title: '检查预览', status: 'completed' },
  { id: 'build', title: '桌面应用构建', status: 'completed' },
] as const;
const tasks = [
  { title: '桌面应用构建', status: '已完成' },
  { title: '检查预览', status: '待处理' },
  { title: '校验安装包', status: '进行中' },
];
const trail = [{ label: '全部任务', href: '#tasks' }];
const ignore = () => {};

function TaskList() {
  return (
    <>
      <PageHeader title="全部任务" icon={<SquareCheck />} />
      <ScrollArea label="任务列表">
        <Table aria-label="全部任务">
          <thead>
            <TableRow>
              <TableHead scope="col">任务名称</TableHead>
              <TableHead scope="col">状态</TableHead>
            </TableRow>
          </thead>
          <tbody>
            {tasks.map(({ title, status }) => (
              <TableRow key={title}>
                <TableCell>{title}</TableCell>
                <TableCell>{status}</TableCell>
              </TableRow>
            ))}
          </tbody>
        </Table>
      </ScrollArea>
    </>
  );
}

function TaskDetail() {
  return (
    <DetailLayout
      header={<PageHeader variant="detail" title="桌面应用构建" breadcrumbs={trail} />}
      inspector={
        <div className="grid gap-1.5">
          <h2 className="px-2 text-caption font-medium text-muted-foreground">任务属性</h2>
          <PropertyList>
            <PropertyRow label="状态" value="已完成" />
            <PropertyRow label="工作区" value="桌面端" />
          </PropertyList>
        </div>
      }
    >
      <h1 className="text-title font-semibold">桌面应用构建</h1>
      <p className="mt-2 text-body text-muted-foreground">构建桌面应用并校验安装包。</p>
    </DetailLayout>
  );
}

export function LayoutFixture({
  detail = false,
  topBarMode = 'chrome',
}: {
  detail?: boolean;
  topBarMode?: 'chrome' | 'tabs';
}) {
  const [activeId, setActiveId] = useState(detail ? 'build' : 'tasks');
  const history = {
    canGoBack: detail,
    canGoForward: false,
    onBack: ignore,
    onForward: ignore,
  };
  return (
    <AppShell
      titleBarInset="mac"
      rail={
        <IconRail footer={<IconRailItem label="设置" icon={<Settings />} />}>
          <IconRailItem label="任务" icon={<SquareCheck />} active />
          <IconRailItem label="对话" icon={<MessageSquare />} unreadCount={2} />
        </IconRail>
      }
      topBar={topBarMode === 'chrome' ? <ShellTopBar history={history} /> : undefined}
      tabBar={
        topBarMode === 'tabs' ? (
          <TabBar
            tabs={tabs}
            activeId={activeId}
            onSelect={setActiveId}
            onClose={ignore}
            onCloseOthers={ignore}
          />
        ) : undefined
      }
    >
      {detail ? <TaskDetail /> : <TaskList />}
    </AppShell>
  );
}
