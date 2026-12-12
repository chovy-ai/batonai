import { Button, SearchInput, Tooltip, TooltipProvider } from '@batonai/ui/components';
import * as icons from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useId, useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { IconSizeExamples, IconStatusExamples, IconTaskExample } from './icon-examples';

const meta = { title: 'Foundations/Icons', tags: ['catalog'] } satisfies Meta;
export default meta;

const iconUsages: Partial<Record<keyof typeof icons, string>> = {
  AntigravityLogo: 'Antigravity · 对话',
  ArrowLeftRight: '排序 · 交换',
  ArrowUp: '发送消息',
  AtSign: '插入引用 · 提及（@）',
  Bot: '智能体',
  ClaudeLogo: 'Claude Code · 对话',
  Columns3: '显示设置 · 视图选项',
  Ellipsis: '更多操作',
  Filter: '筛选条件',
  Hand: '访问权限 · 请求批准',
  ListFilter: '筛选列表',
  LockOpen: '解锁',
  OpenAIBlossom: 'Codex · 对话',
  PanelLeft: '左侧栏展开 / 收起',
  PanelRight: '右侧检查器展开 / 收起',
  Pause: '暂停队列',
  Plus: '创建项目 · 添加附件',
  Search: '搜索',
  ShieldCheck: '安全确认',
  ShieldTerminal: '访问权限 · 自动编辑',
  ShieldWarning: '访问权限 · 完全自动',
  Square: '停止运行',
  SquareKanban: '任务 · 看板',
  SquarePen: '新建任务 · 撰写',
  Tag: '标签',
  ListTodo: '全部任务',
  CircleUser: '我的任务',
  BellDot: '未读任务',
  TaskCircle: '任务 · 待办与待规划',
  TaskCircleCheck: '任务 · 已完成',
  TaskEye: '任务 · 待审阅',
  TaskPin: '任务 · 置顶',
  TaskUnassigned: '任务 · 未分配头像',
};
const iconEntries = Object.entries(icons).map(([name, Icon]) => ({
  name,
  Icon,
  usage: iconUsages[name as keyof typeof icons],
}));

function normalizeName(name: string) {
  return name.toLowerCase().replace(/[\s_-]+/g, '');
}

function IconIndex() {
  const headingId = useId();
  const [query, setQuery] = useState('');
  const term = normalizeName(query);
  const matches = iconEntries.filter(
    ({ name, usage }) =>
      normalizeName(name).includes(term) || normalizeName(usage ?? '').includes(term),
  );

  return (
    <section aria-labelledby={headingId} className="grid min-w-0 gap-2">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 @lg:grid-cols-[minmax(0,1fr)_16rem_auto]">
        <h2 id={headingId} className="col-start-1 row-start-1 text-body font-medium">
          图标目录
        </h2>
        <div className="col-span-full row-start-2 min-w-0 @lg:col-span-1 @lg:col-start-2 @lg:row-start-1">
          <SearchInput
            aria-label="搜索图标"
            placeholder="搜索名称或用途"
            value={query}
            onValueChange={setQuery}
            shortcut
          />
        </div>
        <p
          role="status"
          className="col-start-2 row-start-1 text-right text-caption text-muted-foreground tabular-nums @lg:col-start-3"
        >
          {matches.length > 0 ? `${matches.length} 枚图标` : '没有匹配的图标'}
        </p>
      </header>
      {matches.length > 0 && (
        <ul
          aria-label="图标"
          className="grid min-w-0 grid-cols-1 gap-x-3 border-t border-border @3xs:grid-cols-2 @xl:grid-cols-3 @2xl:grid-cols-4 @5xl:grid-cols-5 @7xl:grid-cols-6"
        >
          {matches.map(({ name, Icon, usage }) => (
            <li
              key={name}
              className="grid min-w-0 content-start justify-items-center gap-1 border-b border-border px-1 py-2 text-center"
            >
              <code className="text-caption wrap-anywhere">{name}</code>
              <span className="grid size-4 place-items-center text-muted-foreground">
                <Icon aria-hidden="true" size={16} />
              </span>
              {usage && <span className="text-caption text-muted-foreground">{usage}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function IconSendExample() {
  return (
    <CatalogPanel title="撰写区操作">
      <div className="flex items-center gap-2">
        <Tooltip content="发送消息">
          <span className="inline-flex [&>button]:rounded-full [&>button>svg]:size-4">
            <Button size="icon-sm" aria-label="发送消息" disabled>
              <icons.ArrowUp aria-hidden="true" />
            </Button>
          </span>
        </Tooltip>
        <span className="text-caption text-muted-foreground">草稿为空时不可发送</span>
      </div>
    </CatalogPanel>
  );
}

export const Catalog: StoryObj<typeof meta> = {
  render: () => (
    <TooltipProvider>
      <CatalogPage
        title="图标"
        className="content-start max-[720px]:[[data-navigation=closed]_&]:min-h-[calc(100dvh-var(--baton-page-header-height))]"
      >
        <div className="grid items-start gap-4 @2xl:grid-cols-2 @2xl:gap-8">
          <IconTaskExample />
          <div className="grid min-w-0 gap-3">
            <IconSizeExamples />
            <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
              <IconStatusExamples />
              <IconSendExample />
            </div>
          </div>
        </div>
        <IconIndex />
      </CatalogPage>
    </TooltipProvider>
  ),
};
