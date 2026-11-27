import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  type MenuEntry,
  RunStatus,
  type RunStatusValue,
  Spinner,
  Tooltip,
  TruncatedText,
} from '@batonai/ui/components';
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  Ellipsis,
  ListFilter,
  Plus,
} from '@batonai/ui/icons';
import { type ComponentProps, useId, useMemo, useState } from 'react';
import { CatalogPanel } from './catalog-layout';

type IconActionProps = Pick<
  ComponentProps<typeof Button>,
  'children' | 'onClick' | 'aria-controls' | 'aria-expanded' | 'aria-pressed' | 'variant'
> & {
  label: string;
  accessibleLabel?: string;
  size: 'icon-xs' | 'icon-sm' | 'icon' | 'icon-lg';
};

function IconAction({ label, accessibleLabel = label, size, ...buttonProps }: IconActionProps) {
  const active = buttonProps['aria-pressed'] || buttonProps['aria-expanded'];
  return (
    <Tooltip content={label}>
      <Button
        {...buttonProps}
        variant={active ? 'selected' : (buttonProps.variant ?? 'ghost')}
        size={size}
        aria-label={accessibleLabel}
      />
    </Tooltip>
  );
}

interface TaskRowProps {
  title: string;
  elapsed: string;
  status: RunStatusValue;
}

const tasks: readonly TaskRowProps[] = [
  { title: '检查本地服务连接', elapsed: '5 分钟前', status: 'queued' },
  { title: '整理对话记录', elapsed: '20 分钟前', status: 'completed' },
];

function TaskRow({ title, elapsed, status }: TaskRowProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const toggleDetails = usePersistCallback(() => setDetailsOpen((open) => !open));
  const menuItems = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'details',
        label: detailsOpen ? '收起任务详情' : '查看任务详情',
        icon: detailsOpen ? (
          <ChevronDown size={16} aria-hidden="true" />
        ) : (
          <ChevronRight size={16} aria-hidden="true" />
        ),
        onSelect: toggleDetails,
      },
    ],
    [detailsOpen],
  );

  return (
    <li className="group/row min-w-0">
      <div className="flex min-h-(--baton-row-height) flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1 hover:bg-muted">
        <div className="w-full min-w-0 text-body @2xs:w-auto @2xs:flex-1">
          <TruncatedText text={title} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <span className="text-caption whitespace-nowrap text-muted-foreground">{elapsed}</span>
          <RunStatus status={status} />
          <div className="pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:group-focus-within/row:opacity-100 pointer-fine:has-[[data-state=open]]:opacity-100">
            <DropdownMenu
              align="end"
              items={menuItems}
              trigger={
                <IconAction label="更多操作" size="icon-xs" accessibleLabel={`${title}的更多操作`}>
                  <Ellipsis aria-hidden="true" />
                </IconAction>
              }
            />
          </div>
        </div>
      </div>
      <p
        hidden={!detailsOpen}
        className="border-t border-border bg-muted px-2 py-2 text-caption text-muted-foreground"
      >
        <span className="inline-flex items-center gap-1.5">
          <Clock size={12} aria-hidden="true" />
          最后更新于 {elapsed}
        </span>
      </p>
    </li>
  );
}

export function IconTaskExample() {
  const listId = useId();
  const [pendingOnly, setPendingOnly] = useState(false);
  const togglePendingOnly = usePersistCallback(() => setPendingOnly((active) => !active));
  const visibleTasks = pendingOnly ? tasks.filter(({ status }) => status !== 'completed') : tasks;

  return (
    <section aria-labelledby={`${listId}-heading`} className="grid min-w-0 gap-1">
      <header className="flex min-w-0 items-center justify-between gap-2">
        <h2 id={`${listId}-heading`} className="text-body font-medium">
          任务列表
        </h2>
        <IconAction
          label="仅看未完成任务"
          size="icon-sm"
          aria-controls={listId}
          aria-pressed={pendingOnly}
          onClick={togglePendingOnly}
        >
          <ListFilter aria-hidden="true" />
        </IconAction>
      </header>
      <ul id={listId} aria-label="任务" className="divide-y divide-border border-y border-border">
        {visibleTasks.map(({ title, elapsed, status }) => (
          <TaskRow key={title} title={title} elapsed={elapsed} status={status} />
        ))}
      </ul>
    </section>
  );
}

const sizes = [
  { size: 'icon-xs', height: 24, icon: 14 },
  { size: 'icon-sm', height: 28, icon: 16 },
  { size: 'icon', height: 32, icon: 16 },
  { size: 'icon-lg', height: 36, icon: 16 },
] as const;

export function IconSizeExamples() {
  return (
    <CatalogPanel title="图标按钮尺寸">
      <ul className="grid max-w-sm grid-cols-2 gap-2 @2xs:grid-cols-4">
        {sizes.map(({ size, height, icon }) => (
          <li key={size} className="grid min-w-0 justify-items-center gap-1 text-center">
            <div className="flex h-(--baton-control-height-lg) items-center">
              <IconAction
                size={size}
                variant="outline"
                label="创建任务"
                accessibleLabel={`${height} px 按钮示例，创建任务`}
              >
                <Plus aria-hidden="true" />
              </IconAction>
            </div>
            <div className="grid gap-0.5 text-caption">
              <code>{size}</code>
              <span className="text-muted-foreground tabular-nums">
                {height} / {icon} px
              </span>
            </div>
          </li>
        ))}
      </ul>
    </CatalogPanel>
  );
}

export function IconStatusExamples() {
  return (
    <CatalogPanel title="连接状态">
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption font-medium">
        <li className="inline-flex items-center gap-1.5 text-muted-foreground">
          <Spinner size="sm" />
          连接中…
        </li>
        <li className="inline-flex items-center gap-1.5 text-success-foreground">
          <CircleCheck size={12} aria-hidden="true" />
          已连接
        </li>
        <li className="inline-flex items-center gap-1.5 text-destructive">
          <CircleX size={12} aria-hidden="true" />
          连接失败
        </li>
      </ul>
    </CatalogPanel>
  );
}
