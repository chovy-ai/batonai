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
import { Copy, Ellipsis, Settings } from '@batonai/ui/icons';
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
      shortcut: ['Mod', 'C'],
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
                <Ellipsis aria-hidden="true" />
              </Button>
            }
          />
          <AlertDialog
            open={open}
            onOpenChange={setOpen}
            busy={busy}
            trigger={
              <Button size="sm" variant="destructive" disabled={deleted}>
                删除任务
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

const dialogTurns = [
  '确认桌面端构建目标与签名配置',
  '排查本地服务断线后的重连延迟',
  '对比亮暗主题下的对比度检查结果',
  '补齐表单选择器的错误边框样式',
  '更新工作区列表的悬停行操作',
  '验证窄屏下页头筛选的收起行为',
  '整理发布清单与安装包校验结果',
  '汇总回归测试与未覆盖风险说明',
];

function TurnJumpPopover({ onJump }: { onJump: (turn: string) => void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(2);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="end"
      label="对话回合定位"
      padding="none"
      trigger={<Button variant="outline">定位回合（第 {current + 1} 轮）</Button>}
    >
      <ul className="baton-scrollbar max-h-48 w-64 overflow-y-auto overscroll-contain p-1">
        {dialogTurns.map((summary, index) => {
          const active = index === current;
          return (
            <li key={summary}>
              <Button
                size="sm"
                variant={active ? 'selected' : 'ghost'}
                aria-current={active ? 'true' : undefined}
                onClick={() => {
                  setCurrent(index);
                  setOpen(false);
                  onJump(`已定位到第 ${index + 1} 轮「${summary}」`);
                }}
              >
                <span className="max-w-52 truncate text-start">
                  {index + 1}. {summary}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
    </Popover>
  );
}

function OverlaysWorkbench() {
  const [result, setResult] = useState('');
  const [showStatus, setShowStatus] = useState(true);
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setResult('');
    setShowStatus(true);
    setRevision((value) => value + 1);
  };
  const created = (name: string) => setResult(`已创建任务「${name}」`);

  return (
    <TooltipProvider>
      <ComponentWorkbench
        title="浮层与菜单"
        status={result || undefined}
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
                {(control) => (
                  <Switch
                    {...control}
                    checked={showStatus}
                    onCheckedChange={(checked) => {
                      setShowStatus(checked);
                      setResult(checked ? '已显示运行状态' : '已隐藏运行状态');
                    }}
                  />
                )}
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
                label: '长列表回合定位，选后关闭',
                sample: <TurnJumpPopover key={revision} onJump={setResult} />,
              },
              {
                label: '提交失败后保留输入，关闭校验草稿',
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
