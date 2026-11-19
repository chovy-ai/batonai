import {
  AlertDialog,
  Button,
  ContextMenu,
  DropdownMenu,
  Field,
  type MenuEntry,
  Popover,
  Select,
  Switch,
  Tooltip,
  TooltipProvider,
} from '@batonai/ui/components';
import { Copy, MoreHorizontal, Plus, Settings } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComponentWorkbench, WorkbenchMatrix } from './component-workbench';
import { CreateTask, waitForDemoRequest } from './create-task-demo';

const meta = { title: 'Components/Overlays', tags: ['catalog'] } satisfies Meta;
export default meta;

const modes = [
  { value: 'tooltip', label: '说明提示' },
  { value: 'popover', label: '行内设置' },
  { value: 'dialog', label: '创建弹窗' },
] as const;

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
  const [mode, setMode] = useState('tooltip');
  const [fail, setFail] = useState(false);
  const [result, setResult] = useState('');
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setMode('tooltip');
    setFail(false);
    setResult('');
    setRevision((value) => value + 1);
  };
  const created = (name: string) => setResult(`已创建任务「${name}」`);

  return (
    <TooltipProvider>
      <ComponentWorkbench
        title="浮层与菜单"
        description="验证浮层打开方式、键盘操作、焦点回归和异步提交。"
        source="Tooltip · Popover · Dialog · AlertDialog · Menu"
        status={result || `当前样例 · ${modes.find((item) => item.value === mode)?.label}`}
        onReset={reset}
        preview={
          <div key={revision} className="flex flex-wrap gap-2">
            {mode === 'tooltip' && (
              <Tooltip content="新建任务">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="新建任务"
                  onClick={() => setMode('dialog')}
                >
                  <Plus aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
            {mode === 'popover' && (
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
            )}
            {mode === 'dialog' && <CreateTask fail={fail} onCreated={created} />}
          </div>
        }
        inspector={
          <>
            <Field label="浮层">
              {(control) => (
                <Select {...control} options={modes} value={mode} onValueChange={setMode} />
              )}
            </Field>
            <Field label="模拟请求失败" layout="inline">
              {(control) => <Switch {...control} checked={fail} onCheckedChange={setFail} />}
            </Field>
          </>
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
              { label: '提交失败后保留输入', sample: <CreateTask fail onCreated={created} /> },
            ]}
          />
        }
        scenario={<TaskActions key={revision} onAction={setResult} />}
        specification="Popover 放置行内选择或显示设置，Dialog 承载轻量表单，AlertDialog 确认不可逆操作。菜单支持方向键、回车与 Esc，弹窗提交中保留现场。"
        code={`<Popover label="显示设置" trigger={<Button variant="outline">显示</Button>}>
  <Field label="显示运行状态" layout="inline">
    {(control) => <Switch {...control} defaultChecked />}
  </Field>
</Popover>`}
      />
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <OverlaysWorkbench /> };
