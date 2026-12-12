import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  CopyButton,
  Field,
  Popover,
  Switch,
  Toaster,
  TooltipProvider,
  toast,
} from '@batonai/ui/components';
import { Plus, Settings } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react';
import { ComponentWorkbench } from './component-workbench';
import { CreateTask } from './create-task-demo';
import { OverlayCommandSearch } from './overlay-command-search';
import { demoTaskLink, OverlayTaskActions } from './overlay-task-actions';

const meta = { title: 'Components/Overlays', tags: ['catalog'] } satisfies Meta;
export default meta;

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

function TurnJumpPopover() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(2);
  const list = useRef<HTMLUListElement>(null);

  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    event.preventDefault();
    const nextIndex = Math.max(
      0,
      Math.min(dialogTurns.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)),
    );
    list.current?.querySelectorAll('button')[nextIndex]?.focus();
  };

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="end"
      label="对话回合定位"
      padding="none"
      onOpenAutoFocus={(event) => {
        const selected = list.current?.querySelector<HTMLButtonElement>(
          'button[aria-current="true"]',
        );
        if (selected) {
          event.preventDefault();
          selected.focus();
        }
      }}
      trigger={
        <Button size="sm" variant="ghost">
          <span className="text-muted-foreground">定位回合（第 {current + 1} 轮）</span>
        </Button>
      }
    >
      <ul
        ref={list}
        className="baton-scrollbar max-h-[min(--spacing(48),calc(var(--radix-popover-content-available-height)-2px))] w-64 max-w-[calc(var(--radix-popover-content-available-width)-2px)] overflow-y-auto overscroll-contain p-1"
      >
        {dialogTurns.map((summary, index) => {
          const active = index === current;
          return (
            <li key={summary} className="[&>button]:w-full [&>button]:justify-start">
              <Button
                size="sm"
                variant={active ? 'selected' : 'ghost'}
                aria-current={active ? 'true' : undefined}
                onKeyDown={(event) => moveFocus(event, index)}
                onClick={() => {
                  setCurrent(index);
                  setOpen(false);
                }}
              >
                <span className="min-w-0 truncate text-start">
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

function OverlaySamples({
  examples,
}: {
  examples: readonly { label: string; sample: ReactNode }[];
}) {
  return (
    <dl className="grid divide-y divide-(--baton-border-divider) @min-[42rem]:grid-cols-3 @min-[42rem]:divide-x @min-[42rem]:divide-y-0">
      {examples.map(({ label, sample }) => (
        <div
          key={label}
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 first:pt-0 last:pb-0 @max-[20rem]:grid-cols-1 @min-[42rem]:grid-cols-1 @min-[42rem]:content-start @min-[42rem]:px-3 @min-[42rem]:py-0 @min-[42rem]:first:pl-0 @min-[42rem]:last:pr-0"
        >
          <dt className="text-caption text-muted-foreground">{label}</dt>
          <dd className="min-w-0">{sample}</dd>
        </div>
      ))}
    </dl>
  );
}

function OverlaysWorkbench() {
  const [showStatus, setShowStatus] = useState(true);
  const [revision, setRevision] = useState(0);
  const fallbackFocus = useRef<HTMLButtonElement>(null);
  const reset = () => {
    toast.dismiss();
    setShowStatus(true);
    setRevision((value) => value + 1);
  };
  const created = usePersistCallback((name: string) => toast.success(`已创建任务「${name}」`));
  const notifyNavigation = usePersistCallback((message: string) => toast.info(message));
  const focusFallback = usePersistCallback(() => fallbackFocus.current?.focus());

  return (
    <TooltipProvider>
      <Toaster />
      <ComponentWorkbench
        title="浮层与菜单"
        onReset={reset}
        preview={
          <div key={revision} className="flex flex-wrap items-center gap-2">
            <CreateTask onCreated={created} />
            <Popover
              label="显示设置"
              padding="none"
              trigger={
                <Button size="sm" variant="ghost">
                  <Settings aria-hidden="true" className="text-muted-foreground" />
                  <span className="text-muted-foreground">显示设置</span>
                </Button>
              }
            >
              <div className="w-48 px-3 py-2">
                <Field label="显示运行状态" layout="inline">
                  {(control) => (
                    <Switch
                      {...control}
                      size="compact"
                      checked={showStatus}
                      onCheckedChange={setShowStatus}
                    />
                  )}
                </Field>
              </div>
            </Popover>
            <OverlayCommandSearch onAction={notifyNavigation} />
          </div>
        }
        matrix={
          <OverlaySamples
            examples={[
              {
                label: '悬停或 Tab 聚焦',
                sample: (
                  <CopyButton
                    key={revision}
                    value={demoTaskLink}
                    label="复制任务链接"
                    copiedLabel="已复制任务链接"
                    size="icon-sm"
                  />
                ),
              },
              {
                label: '长列表回合定位，选后关闭',
                sample: <TurnJumpPopover key={revision} />,
              },
              {
                label: '提交失败后保留输入，关闭校验草稿',
                sample: (
                  <CreateTask
                    key={revision}
                    fail
                    onCreated={created}
                    trigger={
                      <Button ref={fallbackFocus} size="sm" variant="ghost">
                        <Plus aria-hidden="true" />
                        创建任务
                      </Button>
                    }
                  />
                ),
              },
            ]}
          />
        }
        scenario={
          <OverlayTaskActions
            key={revision}
            showStatus={showStatus}
            onAction={notifyNavigation}
            onDeletedFocus={focusFallback}
          />
        }
      />
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <OverlaysWorkbench /> };
