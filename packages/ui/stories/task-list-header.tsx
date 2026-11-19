import {
  Badge,
  Button,
  Checkbox,
  Field,
  Kbd,
  PageHeader,
  type PageHeaderScopeOption,
  Popover,
  SearchInput,
  Tooltip,
} from '@batonai/ui/components';
import { ListChecks, Plus, Search, Settings } from '@batonai/ui/icons';
import type { ComponentProps } from 'react';
import { CreateTask } from './create-task-demo';

export type TaskScope = 'all' | 'mine' | 'open';

const taskScopes = [
  { value: 'all', label: '全部任务' },
  { value: 'mine', label: '我的任务' },
  { value: 'open', label: '未完成任务' },
] as const satisfies readonly PageHeaderScopeOption[];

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
  showAssignee,
  onShowAssigneeChange,
  onResetFilters,
  onCreated,
}: {
  showControls: boolean;
  scope: TaskScope;
  onScopeChange: (scope: TaskScope) => void;
  query: string;
  onQueryChange: (query: string) => void;
  showAssignee: boolean;
  onShowAssigneeChange: (show: boolean) => void;
  onResetFilters: () => void;
  onCreated: (title: string) => void;
}) {
  const activeScope = taskScopes.find((option) => option.value === scope) ?? taskScopes[0];
  const hasFilters = scope !== 'all' || query.trim().length > 0;
  const search = (
    <div className="w-full max-w-xs">
      <SearchInput
        aria-label="搜索任务"
        placeholder="输入任务标题…"
        size="sm"
        shortcut
        value={query}
        onValueChange={onQueryChange}
      />
    </div>
  );

  return (
    <PageHeader
      title={activeScope.label}
      icon={<ListChecks />}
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
            {scope !== 'all' && <Badge>{activeScope.label}</Badge>}
            {query.trim() && <Badge>关键词：{query.trim()}</Badge>}
            <Button size="xs" variant="ghost" onClick={onResetFilters}>
              清除筛选
            </Button>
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
                trigger={
                  <Tooltip
                    content={
                      <span className="inline-flex items-center gap-1.5">
                        搜索任务 <Kbd>/</Kbd>
                      </span>
                    }
                  >
                    <Button
                      size="icon-sm"
                      variant={query.trim() ? 'selected' : 'ghost'}
                      aria-label="搜索任务"
                    >
                      <Search aria-hidden="true" />
                    </Button>
                  </Tooltip>
                }
              >
                {search}
              </Popover>
            </div>
            <Popover
              align="end"
              label="显示设置"
              trigger={
                <Tooltip content="显示设置">
                  <Button size="icon-sm" variant="ghost" aria-label="显示设置">
                    <Settings aria-hidden="true" />
                  </Button>
                </Tooltip>
              }
            >
              <Field label="显示负责人" layout="inline">
                {(control) => (
                  <Checkbox
                    {...control}
                    checked={showAssignee}
                    onCheckedChange={(checked) => onShowAssigneeChange(checked === true)}
                  />
                )}
              </Field>
            </Popover>
            <CreateTask trigger={<TaskCreationTrigger />} onCreated={onCreated} />
          </>
        )
      }
    />
  );
}
