import {
  Avatar,
  Badge,
  Button,
  Command,
  type CommandOption,
  Dialog,
  DropdownMenu,
  Kbd,
  PageHeader,
  Tooltip,
  TooltipProvider,
} from '@batonai/ui/components';
import { Ellipsis, ListChecks, PanelRightOpen, Search } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { CatalogPanel } from './catalog-layout';
import { ComponentWorkbench } from './component-workbench';
import { SearchStateMatrix } from './search-state-matrix';
import { TaskListScenario } from './task-list-scenario';

const meta = { title: 'Components/Lists and Search', tags: ['catalog'] } satisfies Meta;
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
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const openCommand = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.repeat) {
        event.preventDefault();
        setOpen((previous) => !previous);
      }
    };
    window.addEventListener('keydown', openCommand);
    return () => window.removeEventListener('keydown', openCommand);
  }, []);

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="命令面板"
      trigger={
        <Button variant="outline">
          <Search aria-hidden="true" />
          打开命令面板 <Kbd keys={['Mod', 'K']} />
        </Button>
      }
    >
      <div className="mb-3 overflow-hidden rounded-lg border border-border">
        <Command
          label="搜索命令"
          placeholder="搜索任务或设置…"
          options={commands}
          onSelect={(value) => {
            const command = commands.find((option) => option.value === value);
            if (command) {
              onAction(command.label);
            }
            setOpen(false);
          }}
        />
      </div>
    </Dialog>
  );
}

function ListsAndSearchWorkbench() {
  const [action, setAction] = useState('');
  const [revision, setRevision] = useState(0);

  return (
    <TooltipProvider>
      <ComponentWorkbench
        title="列表与搜索"
        status={action && `已选择「${action}」`}
        onReset={() => {
          setAction('');
          setRevision((value) => value + 1);
        }}
        preview={<CommandLauncher key={revision} onAction={setAction} />}
        matrix={<SearchStateMatrix key={revision} />}
        scenario={<TaskListScenario key={revision} />}
      >
        <CatalogPanel title="布局与尺寸">
          <div className="catalog-panel-body grid gap-4 @min-[40rem]:grid-cols-2">
            <div className="grid min-w-0 gap-3">
              <div>
                <h3 className="mb-2 text-label font-medium">无筛选页头</h3>
                <div className="overflow-hidden rounded-lg border border-border">
                  <PageHeader title="运行记录" icon={<ListChecks />} />
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-label font-medium">详情页面包屑页头与工具栏</h3>
                <div className="overflow-hidden rounded-lg border border-border">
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
                          trigger={
                            <Tooltip content="更多操作">
                              <Button size="icon-sm" variant="ghost" aria-label="更多操作">
                                <Ellipsis aria-hidden="true" />
                              </Button>
                            </Tooltip>
                          }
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
                        <Badge>主智能体</Badge>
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
                <h3 className="mb-2 text-label font-medium">快捷键跨平台呈现</h3>
                <div className="grid gap-2 rounded-lg border border-border p-3 text-label">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">macOS</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Kbd keys={['Mod', 'K']} platform="mac" />
                      <Kbd keys={['Mod', 'Enter']} platform="mac" />
                      <Kbd keys={['Mod', 'Shift', 'P']} platform="mac" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">Windows</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Kbd keys={['Mod', 'K']} platform="windows" />
                      <Kbd keys={['Mod', 'Enter']} platform="windows" />
                      <Kbd keys={['Mod', 'Shift', 'P']} platform="windows" />
                    </div>
                  </div>
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-label font-medium">头像形状、尺寸与回退</h3>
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
      </ComponentWorkbench>
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <ListsAndSearchWorkbench /> };
