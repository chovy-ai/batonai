import {
  AlertDialog,
  Button,
  ContextMenu,
  DropdownMenu,
  Field,
  type MenuEntry,
  Popover,
  Switch,
  Tooltip,
  TooltipProvider,
} from '@batonai/ui/components';
import { Copy, MoreHorizontal, Settings } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComponentWorkbench, WorkbenchMatrix } from './component-workbench';
import { CreateTask, waitForDemoRequest } from './create-task-demo';

const meta = { title: 'Components/Overlays', tags: ['catalog'] } satisfies Meta;
export default meta;

function TaskActions({ onAction }: { onAction: (action: string) => void }) {
  const [pinned, setPinned] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const items: MenuEntry[] = [
    { id: 'label', type: 'label', label: '任务操作' },
    {
      id: 'copy',
      label: '复制链接',
      icon: <Copy size={14} aria-hidden="true" />,
      shortcut: '⌘ C',
      onSelect: () => onAction('已复制任务链接'),
    },
    { id: 'pin', type: 'checkbox', label: '置顶任务', checked: pinned, onCheckedChange: setPinned },
    { id: 'separator', type: 'separator' },
    { id: 'archive', label: '归档任务', disabled: true, onSelect: () => onAction('已归档任务') },
  ];
  const remove = async () => {
    setBusy(true);
    await waitForDemoRequest();
    setBusy(false);
    setOpen(false);
    setDeleted(true);
    onAction('已删除任务「检查构建结果」');
  };

  return (
    <div className="grid gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-border p-2">
        <ContextMenu items={items}>
          <Button variant="ghost" disabled={deleted}>
            检查构建结果
          </Button>
        </ContextMenu>
        <div className="ml-auto flex flex-wrap gap-2">
          <DropdownMenu
            items={items}
            align="end"
            trigger={
              <Button size="icon" variant="ghost" disabled={deleted} aria-label="任务操作">
                <MoreHorizontal aria-hidden="true" />
              </Button>
            }
          />
          <AlertDialog
            open={open}
            onOpenChange={setOpen}
            busy={busy}
            trigger={
              <Button size="sm" variant="destructive" disabled={deleted}>
                删除
              </Button>
            }
            title="删除任务"
            description="任务「检查构建结果」及其运行记录将被删除，此操作无法撤销。"
            confirmLabel="删除任务"
            pendingLabel="删除中…"
            variant="destructive"
            onConfirm={remove}
          />
        </div>
      </div>
      <p className="text-caption text-muted-foreground">
        右键点击任务名称，或打开「任务操作」查看同一组操作。
      </p>
    </div>
  );
}

function OverlaysWorkbench() {
  const [result, setResult] = useState('');
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setResult('');
    setRevision((value) => value + 1);
  };
  const created = (name: string) => setResult(`已创建任务「${name}」`);

  return (
    <TooltipProvider>
      <ComponentWorkbench
        title="浮层与菜单"
        status={result || '等待操作'}
        onReset={reset}
        preview={
          <div key={revision} className="flex flex-wrap gap-2">
            <CreateTask onCreated={created} />
            <Popover
              label="显示设置"
              trigger={
                <Button variant="outline">
                  <Settings aria-hidden="true" />
                  显示设置
                </Button>
              }
            >
              <Field label="显示运行状态" layout="inline">
                {(control) => <Switch {...control} defaultChecked />}
              </Field>
            </Popover>
          </div>
        }
        matrix={
          <WorkbenchMatrix
            examples={[
              {
                label: '悬停或 Tab 聚焦',
                sample: (
                  <Tooltip content="复制任务链接">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="复制任务链接"
                      onClick={() => setResult('已复制任务链接')}
                    >
                      <Copy aria-hidden="true" />
                    </Button>
                  </Tooltip>
                ),
              },
              {
                label: '左对齐浮层，Esc 关闭',
                sample: (
                  <Popover label="当前排序" trigger={<Button variant="outline">查看排序</Button>}>
                    <p className="text-label">最近更新</p>
                  </Popover>
                ),
              },
              {
                label: '提交失败后保留输入',
                sample: <CreateTask key={revision} fail onCreated={created} />,
              },
            ]}
          />
        }
        scenario={<TaskActions key={revision} onAction={setResult} />}
      />
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <OverlaysWorkbench /> };
