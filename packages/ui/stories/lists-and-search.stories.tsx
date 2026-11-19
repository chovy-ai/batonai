import {
  Avatar,
  Button,
  Command,
  type CommandOption,
  Dialog,
  Kbd,
  PageHeader,
  TooltipProvider,
} from '@batonai/ui/components';
import { ListChecks, Search } from '@batonai/ui/icons';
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
  { value: 'settings', label: '打开设置', group: '工作区', keywords: ['偏好', 'settings'] },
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
          打开命令面板 <Kbd>⌘ / Ctrl K</Kbd>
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
            <div className="min-w-0">
              <h3 className="mb-2 text-label font-medium">无筛选页头</h3>
              <div className="overflow-hidden rounded-lg border border-border">
                <PageHeader title="运行记录" icon={<ListChecks />} />
              </div>
            </div>
            <div className="min-w-0">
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
        </CatalogPanel>
      </ComponentWorkbench>
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <ListsAndSearchWorkbench /> };
