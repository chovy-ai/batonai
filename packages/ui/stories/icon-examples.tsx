import { usePersistCallback } from '@batonai/ui';
import {
  Badge,
  Button,
  DropdownMenu,
  type MenuEntry,
  RunStatus,
  type RunStatusValue,
  Spinner,
  Tooltip,
} from '@batonai/ui/components';
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock,
  Ellipsis,
  ListFilter,
  Plus,
} from '@batonai/ui/icons';
import { type ComponentProps, useId, useState } from 'react';
import { CatalogPanel } from './catalog-layout';

type IconActionProps = Pick<
  ComponentProps<typeof Button>,
  'children' | 'onClick' | 'aria-controls' | 'aria-expanded' | 'aria-pressed'
> & {
  label: string;
  accessibleLabel?: string;
  size: 'icon-xs' | 'icon-sm' | 'icon' | 'icon-lg';
  variant?: 'ghost' | 'outline';
};

function IconAction({
  label,
  accessibleLabel = label,
  size,
  variant = 'ghost',
  ...buttonProps
}: IconActionProps) {
  const active = buttonProps['aria-pressed'] || buttonProps['aria-expanded'];
  return (
    <Tooltip content={label}>
      <Button
        {...buttonProps}
        variant={active ? 'selected' : variant}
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
  const id = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const toggleDetails = usePersistCallback(() => setDetailsOpen((open) => !open));
  const menuItems: readonly MenuEntry[] = [
    {
      id: 'details',
      label: detailsOpen ? '收起任务详情' : '查看任务详情',
      icon: detailsOpen ? (
        <ChevronDown size={14} aria-hidden="true" />
      ) : (
        <ChevronRight size={14} aria-hidden="true" />
      ),
      onSelect: toggleDetails,
    },
  ];

  return (
    <li className="group/row min-w-0">
      <div className="relative flex min-h-(--baton-row-height) flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 py-1 hover:bg-muted">
        <span className="min-w-0 text-body">{title}</span>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-1 text-caption text-muted-foreground sm:inline-flex">
            <Clock size={12} aria-hidden="true" />
            {elapsed}
          </span>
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
        id={`${id}-details`}
        hidden={!detailsOpen}
        className="border-t border-border bg-muted px-2 py-2 text-caption text-muted-foreground"
      >
        最后更新于 {elapsed}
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
    <CatalogPanel title="任务列表">
      <div className="catalog-panel-body grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-label font-medium">
            <ClipboardList size={16} aria-hidden="true" />
            任务
          </span>
          <IconAction
            label="仅看未完成任务"
            size="icon-sm"
            aria-controls={listId}
            aria-pressed={pendingOnly}
            onClick={togglePendingOnly}
          >
            <ListFilter aria-hidden="true" />
          </IconAction>
        </div>
        <ul
          id={listId}
          aria-label="任务"
          className="divide-y divide-border overflow-hidden rounded-lg border border-border"
        >
          {visibleTasks.map(({ title, elapsed, status }) => (
            <TaskRow key={title} title={title} elapsed={elapsed} status={status} />
          ))}
        </ul>
      </div>
    </CatalogPanel>
  );
}

const sizes = [
  { size: 'icon-xs', height: 24, icon: 12 },
  { size: 'icon-sm', height: 28, icon: 14 },
  { size: 'icon', height: 32, icon: 16 },
  { size: 'icon-lg', height: 36, icon: 16 },
] as const;

export function IconSizeExamples() {
  return (
    <CatalogPanel title="图标按钮尺寸">
      <ul className="catalog-panel-body grid grid-cols-2 gap-4 xl:grid-cols-4">
        {sizes.map(({ size, height, icon }) => (
          <li key={size} className="grid justify-items-center gap-1 text-center">
            <IconAction
              size={size}
              variant="outline"
              label="创建任务"
              accessibleLabel={`${height} px 按钮示例，创建任务`}
            >
              <Plus aria-hidden="true" />
            </IconAction>
            <code className="text-caption">{size}</code>
            <span className="text-caption text-muted-foreground">
              按钮 {height} / 图标 {icon} px
            </span>
          </li>
        ))}
      </ul>
    </CatalogPanel>
  );
}

export function IconStatusExamples() {
  return (
    <CatalogPanel title="连接状态">
      <ul className="catalog-panel-body flex flex-wrap items-center gap-2">
        <li>
          <Badge variant="secondary">
            <Spinner size="sm" />
            连接中…
          </Badge>
        </li>
        <li>
          <Badge variant="success">
            <CircleCheck size={12} aria-hidden="true" />
            已连接
          </Badge>
        </li>
        <li>
          <Badge variant="destructive">
            <CircleX size={12} aria-hidden="true" />
            连接失败
          </Badge>
        </li>
      </ul>
    </CatalogPanel>
  );
}
