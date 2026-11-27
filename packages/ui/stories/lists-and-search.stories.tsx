import {
  Avatar,
  Button,
  CommandDialog,
  type CommandOption,
  DropdownMenu,
  Kbd,
  PageHeader,
  Tooltip,
  TooltipProvider,
} from '@batonai/ui/components';
import { Ellipsis, ListChecks, PanelRightOpen, RotateCcw, Search } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { SearchStateMatrix } from './search-state-matrix';
import { TaskListScenario } from './task-list-scenario';
import { VirtualListDemo } from './virtual-list-demo';

const meta = {
  title: 'Components/Lists and Search',
  tags: ['catalog'],
} satisfies Meta;
export default meta;

const commands: readonly CommandOption[] = [
  { value: 'create', label: '创建任务', group: '任务', shortcut: 'N' },
  { value: 'my-tasks', label: '查看我的任务', group: '任务' },
  { value: 'completed', label: '查看已完成任务', group: '任务' },
  { value: 'running', label: '查看运行', group: '运行' },
  { value: 'history', label: '查看运行记录', group: '运行' },
  { value: 'members', label: '查看工作区成员', group: '工作区' },
  {
    value: 'settings',
    label: '打开设置',
    group: '工作区',
    keywords: ['偏好', 'settings'],
    shortcut: ['Mod', ','],
  },
];

function CommandLauncher({ onAction }: { onAction: (action: string) => void }) {
  return (
    <CommandDialog
      title="命令面板"
      placeholder="搜索任务或设置…"
      options={commands}
      onSelect={(value) => {
        const command = commands.find((option) => option.value === value);
        if (command) {
          onAction(command.label);
        }
      }}
      trigger={
        <Button size="sm" variant="ghost">
          <Search aria-hidden="true" />
          打开命令面板 <Kbd keys={['Mod', 'K']} />
        </Button>
      }
    />
  );
}

function TaskActionsTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Tooltip content="更多操作">
      <Button {...props} size="icon-sm" variant="ghost" aria-label="更多操作">
        <Ellipsis aria-hidden="true" />
      </Button>
    </Tooltip>
  );
}

function ListsAndSearchWorkbench() {
  const [action, setAction] = useState('');
  const [revision, setRevision] = useState(0);

  return (
    <TooltipProvider>
      <CatalogPage
        title="列表与搜索"
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setAction('');
              setRevision((value) => value + 1);
            }}
          >
            <RotateCcw aria-hidden="true" />
            重置样例
          </Button>
        }
      >
        <p role="status" className={action ? 'text-caption text-muted-foreground' : 'sr-only'}>
          {action && `已选择「${action}」`}
        </p>
        <TaskListScenario key={revision} />
        <CatalogPanel title="交互预览">
          <div className="flex border-y border-border py-1">
            <CommandLauncher key={revision} onAction={setAction} />
          </div>
        </CatalogPanel>
        <CatalogPanel title="状态对照">
          <SearchStateMatrix key={revision} />
        </CatalogPanel>
        <CatalogPanel title="虚拟列表">
          <VirtualListDemo key={revision} />
        </CatalogPanel>
        <CatalogPanel title="布局与尺寸">
          <div className="grid gap-4 @min-[40rem]:grid-cols-2">
            <div className="grid min-w-0 content-start gap-4">
              <div>
                <p className="mb-2 text-caption text-muted-foreground">无筛选页头</p>
                <div className="border-t border-border">
                  <PageHeader title="运行记录" icon={<ListChecks />} />
                </div>
              </div>
              <div>
                <p className="mb-2 text-caption text-muted-foreground">详情页面包屑页头与工具栏</p>
                <div className="border-t border-border">
                  <PageHeader
                    variant="detail"
                    breadcrumbs={[
                      {
                        label: '任务',
                        href: '#tasks',
                        onClick: (event) => {
                          event.preventDefault();
                          setAction('返回任务列表');
                        },
                      },
                    ]}
                    title="检查构建结果"
                    actions={
                      <>
                        <Button size="sm" onClick={() => setAction('再次运行')}>
                          再次运行
                        </Button>
                        <DropdownMenu
                          align="end"
                          items={[
                            {
                              id: 'copy-link',
                              label: '复制链接',
                              shortcut: ['Mod', 'C'],
                              onSelect: () => setAction('复制任务链接'),
                            },
                            {
                              id: 'archive',
                              label: '归档任务',
                              onSelect: () => setAction('归档任务'),
                            },
                          ]}
                          trigger={<TaskActionsTrigger />}
                        />
                        <Tooltip content="切换属性面板">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="切换属性面板"
                            onClick={() => setAction('切换属性面板')}
                          >
                            <PanelRightOpen aria-hidden="true" />
                          </Button>
                        </Tooltip>
                      </>
                    }
                    toolbar={
                      <>
                        <span className="text-caption text-muted-foreground">主智能体</span>
                        <span aria-hidden="true" className="text-caption text-muted-foreground">
                          ·
                        </span>
                        <span className="text-caption text-muted-foreground">
                          上次更新于 5 分钟前
                        </span>
                      </>
                    }
                  />
                </div>
              </div>
            </div>
            <div className="grid min-w-0 content-start gap-4">
              <div>
                <p className="mb-2 text-caption text-muted-foreground">快捷键跨平台呈现</p>
                <dl className="divide-y divide-border border-y border-border text-caption">
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <dt className="text-muted-foreground">macOS</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <Kbd keys={['Mod', 'K']} platform="mac" />
                      <Kbd keys={['Mod', 'Enter']} platform="mac" />
                      <Kbd keys={['Mod', 'Shift', 'P']} platform="mac" />
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <dt className="text-muted-foreground">输入菜单提示</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <Kbd size="hint">Tab</Kbd>
                      <Kbd size="hint">↑ ↓</Kbd>
                      <Kbd size="hint">↵</Kbd>
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <dt className="text-muted-foreground">Windows</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <Kbd keys={['Mod', 'K']} platform="windows" />
                      <Kbd keys={['Mod', 'Enter']} platform="windows" />
                      <Kbd keys={['Mod', 'Shift', 'P']} platform="windows" />
                    </dd>
                  </div>
                </dl>
              </div>
              <div>
                <p className="mb-2 text-caption text-muted-foreground">头像形状、尺寸与回退</p>
                <div className="grid gap-3">
                  <div className="flex flex-wrap items-end gap-4">
                    <span className="w-10 text-caption text-muted-foreground">圆形</span>
                    <div className="grid justify-items-center gap-1">
                      <Avatar name="林晓" size="sm" />
                      <span className="text-caption text-muted-foreground">24 px</span>
                    </div>
                    <div className="grid justify-items-center gap-1">
                      <Avatar name="林晓" />
                      <span className="text-caption text-muted-foreground">32 px</span>
                    </div>
                    <div className="grid justify-items-center gap-1">
                      <Avatar name="林晓" size="lg" src="data:image/png;base64,invalid" />
                      <span className="text-caption text-muted-foreground">40 px</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-4">
                    <span className="w-10 text-caption text-muted-foreground">方形</span>
                    <div className="grid justify-items-center gap-1">
                      <Avatar name="构建服务" shape="square" size="sm" />
                      <span className="text-caption text-muted-foreground">24 px</span>
                    </div>
                    <div className="grid justify-items-center gap-1">
                      <Avatar name="构建服务" shape="square" />
                      <span className="text-caption text-muted-foreground">32 px</span>
                    </div>
                    <div className="grid justify-items-center gap-1">
                      <Avatar
                        name="构建服务"
                        shape="square"
                        size="lg"
                        src="data:image/png;base64,invalid"
                      />
                      <span className="text-caption text-muted-foreground">40 px</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </CatalogPanel>
      </CatalogPage>
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <ListsAndSearchWorkbench /> };
