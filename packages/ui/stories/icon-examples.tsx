import { usePersistCallback } from '@batonai/ui';
import { Badge, Button, Spinner } from '@batonai/ui/components';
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
import {
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  useId,
  useRef,
  useState,
} from 'react';
import { CatalogPanel } from './catalog-layout';

type IconActionProps = Pick<
  ComponentProps<typeof Button>,
  'children' | 'ref' | 'onClick' | 'onKeyDown' | 'aria-controls' | 'aria-expanded' | 'aria-pressed'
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
    <span className="group relative inline-flex">
      <Button
        {...buttonProps}
        variant={active ? 'selected' : variant}
        size={size}
        aria-label={accessibleLabel}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none invisible absolute end-0 top-full z-10 mt-1 rounded-md border border-border bg-card px-2 py-1 text-xs whitespace-nowrap text-card-foreground group-has-[button:focus-visible]:visible group-hover:visible"
      >
        {label}
      </span>
    </span>
  );
}

interface TaskRowProps {
  title: string;
  elapsed: string;
  completed: boolean;
}

const tasks: readonly TaskRowProps[] = [
  { title: '检查本地服务连接', elapsed: '5 分钟前', completed: false },
  { title: '整理对话记录', elapsed: '20 分钟前', completed: true },
];

function TaskRow({ title, elapsed, completed }: TaskRowProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const toggleActions = usePersistCallback(() => setActionsOpen((open) => !open));
  const toggleDetails = usePersistCallback(() => {
    setDetailsOpen((open) => !open);
    setActionsOpen(false);
    trigger.current?.focus();
  });
  const dismissActions = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && actionsOpen) {
      event.preventDefault();
      setActionsOpen(false);
      trigger.current?.focus();
    }
  });
  const closeWhenFocusLeaves = usePersistCallback((event: FocusEvent<HTMLLIElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setActionsOpen(false);
    }
  });

  return (
    <li className="group/row min-w-0" onBlur={closeWhenFocusLeaves}>
      <div className="relative flex min-h-[var(--baton-row-height)] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 py-1">
        <span className="min-w-0 text-sm">{title}</span>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
            <Clock size={12} aria-hidden="true" />
            {elapsed}
          </span>
          <Badge variant={completed ? 'success' : 'secondary'}>
            {completed ? <CircleCheck size={12} aria-hidden="true" /> : null}
            {completed ? '已完成' : '待处理'}
          </Badge>
          <div className="pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:group-focus-within/row:opacity-100">
            <IconAction
              ref={trigger}
              label="更多操作"
              accessibleLabel={`${title}的更多操作`}
              size="icon-xs"
              aria-expanded={actionsOpen}
              aria-controls={`${id}-actions`}
              onClick={toggleActions}
              onKeyDown={dismissActions}
            >
              <Ellipsis aria-hidden="true" />
            </IconAction>
          </div>
        </div>
        <div
          id={`${id}-actions`}
          hidden={!actionsOpen}
          className="absolute end-2 top-full z-20 rounded-lg border border-border bg-card p-1 text-card-foreground shadow-md"
        >
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={detailsOpen}
            aria-controls={`${id}-details`}
            onClick={toggleDetails}
            onKeyDown={dismissActions}
          >
            {detailsOpen ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            {detailsOpen ? '收起任务详情' : '查看任务详情'}
          </Button>
        </div>
      </div>
      <p
        id={`${id}-details`}
        hidden={!detailsOpen}
        className="border-t border-border bg-muted px-2 py-2 text-xs text-muted-foreground"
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
  const visibleTasks = pendingOnly ? tasks.filter(({ completed }) => !completed) : tasks;

  return (
    <CatalogPanel title="任务列表" source="工具栏 / 行尾操作">
      <div className="catalog-panel-body grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-medium">
            <ClipboardList size={16} aria-hidden="true" />
            任务
          </span>
          <IconAction
            label="仅看待处理任务"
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
          className="divide-y divide-border rounded-lg border border-border"
        >
          {visibleTasks.map(({ title, elapsed, completed }) => (
            <TaskRow key={title} title={title} elapsed={elapsed} completed={completed} />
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
    <CatalogPanel title="图标按钮尺寸" source="Button">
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
            <code className="text-xs">{size}</code>
            <span className="text-xs text-muted-foreground">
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
    <CatalogPanel title="连接状态" source="Badge / Spinner">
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
