import { Alert, Button, EmptyState, SelectionBar, Skeleton, Tabs } from '@batonai/ui/components';
import { useState } from 'react';
import { CreateTask, waitForDemoRequest } from './create-task-demo';
import { TaskListHeader, type TaskScope } from './task-list-header';
import {
  type Task,
  TaskListTable,
  type TaskSortColumn,
  type TaskSortState,
} from './task-list-table';

const initialTasks: readonly Task[] = [
  { id: 1, title: '检查构建结果', assignee: '林晓', done: false },
  { id: 2, title: '整理运行记录', assignee: '陈扬', done: true },
  { id: 3, title: '同步工作区配置', assignee: '林晓', done: false },
  { id: 4, title: '更新发布说明', assignee: '陈扬', done: false },
  { id: 5, title: '归档上周的运行记录', done: true },
];
const pageSize = 3;
const examples = [
  { value: 'populated', label: '有数据' },
  { value: 'loading', label: '加载中' },
  { value: 'error', label: '加载失败' },
  { value: 'empty', label: '首次为空' },
  { value: 'no-results', label: '搜索无结果' },
] as const;
type Example = (typeof examples)[number]['value'];

function TaskList({ example }: { example: Example }) {
  const [tasks, setTasks] = useState(example === 'empty' ? [] : initialTasks);
  const [scope, setScope] = useState<TaskScope>('all');
  const [query, setQuery] = useState(example === 'no-results' ? '发布计划' : '');
  const [sort, setSort] = useState<TaskSortState | undefined>(undefined);
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>(
    example === 'loading' || example === 'error' ? example : 'ready',
  );
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [batchResult, setBatchResult] = useState('');
  const [showAssignee, setShowAssignee] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const search = query.trim();

  const scopedTasks = tasks.filter((task) => {
    if (scope === 'mine') {
      return task.assignee === '林晓';
    }
    if (scope === 'open') {
      return !task.done;
    }
    return true;
  });

  const filteredTasks = search
    ? scopedTasks.filter((task) => task.title.includes(search))
    : scopedTasks;

  const sortedTasks = sort
    ? [...filteredTasks].sort((left, right) => {
        const order =
          sort.column === 'title'
            ? left.title.localeCompare(right.title, 'zh-CN')
            : Number(left.done) - Number(right.done);
        return sort.direction === 'ascending' ? order : -order;
      })
    : filteredTasks;

  const visibleTasks =
    search || scope !== 'all' || showAll ? sortedTasks : sortedTasks.slice(0, pageSize);

  const updateScope = (next: TaskScope) => {
    setScope(next);
    setSelected(new Set());
  };
  const updateQuery = (next: string) => {
    setQuery(next);
    if (next.trim() !== search) {
      setSelected(new Set());
    }
  };
  const resetFilters = () => {
    setScope('all');
    setQuery('');
    setSelected(new Set());
  };
  const toggleSort = (column: TaskSortColumn) => {
    setSort((current) => {
      if (!current || current.column !== column) {
        return { column, direction: 'ascending' };
      }
      if (current.direction === 'ascending') {
        return { column, direction: 'descending' };
      }
      return undefined;
    });
  };
  const selectTasks = (ids: readonly number[], checked: boolean) => {
    if (checked) {
      setBatchResult('');
    }
    setSelected((previous) =>
      checked
        ? new Set([...previous, ...ids])
        : new Set([...previous].filter((id) => !ids.includes(id))),
    );
  };
  const createTask = (title: string) => {
    setTasks((previous) => [
      { id: Math.max(previous[0]?.id ?? 0, initialTasks.length) + 1, title, done: false },
      ...previous,
    ]);
    setSelected(new Set());
    setScope('all');
    setQuery('');
  };
  const retry = async () => {
    setPhase('loading');
    await waitForDemoRequest();
    setPhase('ready');
  };

  return (
    <section
      aria-label="任务列表预览"
      className="@container border-y border-divider bg-card"
      onKeyDown={(event) => {
        if (
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          selected.size > 0 &&
          event.target instanceof HTMLElement &&
          event.currentTarget.contains(event.target) &&
          !event.target.closest('input')
        ) {
          event.preventDefault();
          setSelected(new Set());
        }
      }}
    >
      <TaskListHeader
        showControls={phase === 'ready' && tasks.length > 0}
        scope={scope}
        onScopeChange={updateScope}
        query={query}
        onQueryChange={updateQuery}
        sort={sort}
        onSortChange={setSort}
        showAssignee={showAssignee}
        onShowAssigneeChange={setShowAssignee}
        noResults={visibleTasks.length === 0}
        onResetFilters={resetFilters}
        onCreated={createTask}
      />
      {phase === 'loading' && (
        <div role="status" className="grid gap-1 px-3 py-2">
          <span className="sr-only">正在加载任务</span>
          {Array.from({ length: pageSize }, (_, index) => (
            <Skeleton key={index} shape="row" />
          ))}
        </div>
      )}
      {phase === 'error' && (
        <div className="p-3">
          <Alert
            title="无法加载任务"
            variant="destructive"
            announce
            action={
              <Button size="sm" variant="outline" onClick={retry}>
                重试
              </Button>
            }
          >
            检查本地服务是否已启动，然后重试。
          </Alert>
        </div>
      )}
      {phase === 'ready' && (
        <>
          {tasks.length === 0 ? (
            <EmptyState title="还没有任务" action={<CreateTask onCreated={createTask} />} />
          ) : visibleTasks.length === 0 ? (
            <EmptyState
              kind="no-results"
              title="没有匹配的任务"
              action={
                <Button size="sm" variant="outline" onClick={resetFilters}>
                  清除筛选
                </Button>
              }
            />
          ) : (
            <TaskListTable
              tasks={visibleTasks}
              selected={selected}
              showAssignee={showAssignee}
              sort={sort}
              onSortChange={toggleSort}
              onSelectVisible={(checked) =>
                selectTasks(
                  visibleTasks.map(({ id }) => id),
                  checked,
                )
              }
              onSelectTask={(id, checked) => selectTasks([id], checked)}
              onSetDone={(id, done) => {
                setTasks((previous) =>
                  previous.map((task) => (task.id === id ? { ...task, done } : task)),
                );
                if (scope === 'open' && done) {
                  selectTasks([id], false);
                }
              }}
            />
          )}
          {!search && scope === 'all' && !showAll && tasks.length > pageSize && (
            <div className="flex justify-center border-t border-divider py-1.5">
              <Button size="sm" variant="ghost" onClick={() => setShowAll(true)}>
                加载更多
              </Button>
            </div>
          )}
          <SelectionBar
            count={selected.size}
            summary={`已选 ${selected.size} 个任务`}
            onClear={() => setSelected(new Set())}
            actions={
              <Button
                size="sm"
                disabled={tasks.every((task) => task.done || !selected.has(task.id))}
                onClick={() => {
                  const completedCount = tasks.filter(
                    (task) => !task.done && selected.has(task.id),
                  ).length;
                  setTasks((previous) =>
                    previous.map((task) =>
                      selected.has(task.id) && !task.done ? { ...task, done: true } : task,
                    ),
                  );
                  setSelected(new Set());
                  setBatchResult(`已将 ${completedCount} 个任务标记为完成`);
                }}
              >
                批量标记完成
              </Button>
            }
          />
          <p
            role="status"
            className={
              batchResult
                ? 'border-t border-divider px-3 py-2 text-caption text-muted-foreground'
                : 'sr-only'
            }
          >
            {batchResult}
          </p>
        </>
      )}
    </section>
  );
}

export function TaskListScenario() {
  const [narrow, setNarrow] = useState(false);
  return (
    <section className="catalog-panel" aria-label="实际场景">
      <header className="catalog-panel-header flex items-center justify-between gap-2">
        <h2>实际场景</h2>
        <Button
          size="xs"
          variant={narrow ? 'selected' : 'ghost'}
          aria-pressed={narrow}
          onClick={() => setNarrow((previous) => !previous)}
        >
          窄容器
        </Button>
      </header>
      <Tabs
        label="任务列表状态"
        defaultValue="populated"
        items={examples.map(({ value, label }) => ({
          value,
          label,
          content: (
            <div className={narrow ? 'max-w-[24rem]' : undefined}>
              <TaskList example={value} />
            </div>
          ),
        }))}
      />
    </section>
  );
}
