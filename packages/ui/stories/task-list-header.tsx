import {
  Button,
  Checkbox,
  Field,
  PageHeader,
  type PageHeaderScopeOption,
  Popover,
  SearchInput,
  Select,
  Tooltip,
} from '@batonai/ui/components';
import { Plus, Search, Settings, SquareCheck } from '@batonai/ui/icons';
import { type ComponentProps, useEffect, useRef } from 'react';
import { CreateTask } from './create-task-demo';
import type { TaskSortState } from './task-list-table';

export type TaskScope = 'all' | 'mine' | 'open';

const taskScopes = [
  { value: 'all', label: '全部任务' },
  { value: 'mine', label: '我的任务' },
  { value: 'open', label: '未完成任务' },
] as const satisfies readonly PageHeaderScopeOption[];

const sortOptions = [
  { value: 'default', label: '默认顺序', sort: undefined },
  {
    value: 'title-ascending',
    label: '任务名称升序',
    sort: { column: 'title', direction: 'ascending' },
  },
  {
    value: 'title-descending',
    label: '任务名称降序',
    sort: { column: 'title', direction: 'descending' },
  },
  {
    value: 'done-ascending',
    label: '未完成任务优先',
    sort: { column: 'done', direction: 'ascending' },
  },
  {
    value: 'done-descending',
    label: '已完成任务优先',
    sort: { column: 'done', direction: 'descending' },
  },
] as const satisfies readonly { value: string; label: string; sort: TaskSortState | undefined }[];

function TaskCreationTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Tooltip content="创建任务">
      <Button {...props} variant="ghost" size="icon-sm" aria-label="创建任务">
        <Plus aria-hidden="true" />
      </Button>
    </Tooltip>
  );
}

export function TaskListHeader({
  showControls,
  scope,
  onScopeChange,
  query,
  onQueryChange,
  sort,
  onSortChange,
  showAssignee,
  onShowAssigneeChange,
  noResults,
  onResetFilters,
  onCreated,
}: {
  showControls: boolean;
  scope: TaskScope;
  onScopeChange: (scope: TaskScope) => void;
  query: string;
  onQueryChange: (query: string) => void;
  sort: TaskSortState | undefined;
  onSortChange: (sort: TaskSortState | undefined) => void;
  showAssignee: boolean;
  onShowAssigneeChange: (show: boolean) => void;
  noResults: boolean;
  onResetFilters: () => void;
  onCreated: (title: string) => void;
}) {
  const searchTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!showControls) {
      return;
    }
    const openCompactSearch = (event: KeyboardEvent) => {
      const trigger = searchTrigger.current;
      if (
        event.key !== '/' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        document.activeElement?.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
        ) ||
        document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]:not([hidden])') ||
        !trigger?.getClientRects().length ||
        trigger.closest('[inert], [aria-hidden="true"]')
      ) {
        return;
      }
      event.preventDefault();
      trigger.click();
    };
    window.addEventListener('keydown', openCompactSearch);
    return () => window.removeEventListener('keydown', openCompactSearch);
  }, [showControls]);

  const activeScope = taskScopes.find((option) => option.value === scope) ?? taskScopes[0];
  const hasFilters = scope !== 'all' || query.trim().length > 0;
  const sortValue = sort ? `${sort.column}-${sort.direction}` : 'default';
  const search = (
    <div className="w-full max-w-xs">
      <SearchInput
        aria-label="搜索任务"
        placeholder="输入任务标题…"
        surface="transparent"
        shortcut
        value={query}
        onValueChange={onQueryChange}
      />
    </div>
  );

  return (
    <PageHeader
      title={activeScope.label}
      icon={<SquareCheck />}
      scope={
        showControls
          ? {
              value: scope,
              options: taskScopes,
              onValueChange: (next) => onScopeChange(next as TaskScope),
              label: '切换任务范围',
            }
          : undefined
      }
      filters={showControls ? search : undefined}
      toolbar={
        showControls && hasFilters ? (
          <>
            <span className="text-caption text-muted-foreground">当前筛选</span>
            {scope !== 'all' && <span className="text-caption">{activeScope.label}</span>}
            {query.trim() && (
              <span className="min-w-0 truncate text-caption">关键词：{query.trim()}</span>
            )}
            {!noResults && (
              <Button size="xs" variant="ghost" onClick={onResetFilters}>
                清除筛选
              </Button>
            )}
          </>
        ) : undefined
      }
      actions={
        showControls && (
          <>
            <div className="hidden @max-[36rem]:block">
              <Popover
                align="end"
                label="搜索任务"
                showTriggerTooltip
                trigger={
                  <Button
                    ref={searchTrigger}
                    size="icon-sm"
                    variant={query.trim() ? 'selected' : 'ghost'}
                    aria-label="搜索任务"
                  >
                    <Search aria-hidden="true" />
                  </Button>
                }
              >
                {search}
              </Popover>
            </div>
            <Popover
              align="end"
              label="显示设置"
              showTriggerTooltip
              trigger={
                <Button size="icon-sm" variant="ghost" aria-label="显示设置">
                  <Settings aria-hidden="true" />
                </Button>
              }
            >
              <div className="grid w-44 max-w-full gap-2">
                <Field label="排序">
                  {(control) => (
                    <Select
                      {...control}
                      size="sm"
                      options={sortOptions}
                      value={sortValue}
                      onValueChange={(value) =>
                        onSortChange(sortOptions.find((option) => option.value === value)?.sort)
                      }
                    />
                  )}
                </Field>
                <Field label="显示负责人" layout="inline">
                  {(control) => (
                    <Checkbox
                      {...control}
                      checked={showAssignee}
                      onCheckedChange={(checked) => onShowAssigneeChange(checked === true)}
                    />
                  )}
                </Field>
              </div>
            </Popover>
            <CreateTask trigger={<TaskCreationTrigger />} onCreated={onCreated} />
          </>
        )
      }
    />
  );
}
