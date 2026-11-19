import { Alert, Button, EmptyState, Skeleton, Tabs } from '@batonai/ui/components';
import { useState } from 'react';
import { CreateTask, waitForDemoRequest } from './create-task-demo';
import { TaskListHeader } from './task-list-header';
import { type Task, TaskListTable } from './task-list-table';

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
  const [query, setQuery] = useState(example === 'no-results' ? '发布计划' : '');
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>(
    example === 'loading' || example === 'error' ? example : 'ready',
  );
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [showAssignee, setShowAssignee] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const search = query.trim();
  const visibleTasks = search
    ? tasks.filter((task) => task.title.includes(search))
    : tasks.slice(0, showAll ? undefined : pageSize);

  const updateQuery = (next: string) => {
    setQuery(next);
    if (next.trim() !== search) {
      setSelected(new Set());
    }
  };
  const selectTasks = (ids: readonly number[], checked: boolean) => {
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
    setQuery('');
  };
  const retry = async () => {
    setPhase('loading');
    await waitForDemoRequest();
    setPhase('ready');
  };

  return (
    <div className="@container overflow-hidden rounded-lg border border-border">
      <TaskListHeader
        showControls={phase === 'ready' && tasks.length > 0}
        query={query}
        onQueryChange={updateQuery}
        showAssignee={showAssignee}
        onShowAssigneeChange={setShowAssignee}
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
                <Button size="sm" variant="outline" onClick={() => updateQuery('')}>
                  清除筛选
                </Button>
              }
            />
          ) : (
            <TaskListTable
              tasks={visibleTasks}
              selected={selected}
              showAssignee={showAssignee}
              onSelectVisible={(checked) =>
                selectTasks(
                  visibleTasks.map(({ id }) => id),
                  checked,
                )
              }
              onSelectTask={(id, checked) => selectTasks([id], checked)}
              onSetDone={(id, done) =>
                setTasks((previous) =>
                  previous.map((task) => (task.id === id ? { ...task, done } : task)),
                )
              }
            />
          )}
          {!search && !showAll && tasks.length > pageSize && (
            <div className="flex justify-center p-2">
              <Button size="sm" variant="ghost" onClick={() => setShowAll(true)}>
                加载更多
              </Button>
            </div>
          )}
          {selected.size > 0 && (
            <div className="sticky bottom-3 z-10 px-3 pb-3">
              <div className="mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-popover px-3 py-2 text-popover-foreground shadow-floating motion-safe:animate-[baton-overlay-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)]">
                <p role="status" className="text-caption text-muted-foreground">
                  已选 {selected.size} 个任务
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setSelected(new Set())}>
                    取消选择
                  </Button>
                  <Button
                    size="sm"
                    disabled={tasks.every((task) => task.done || !selected.has(task.id))}
                    onClick={() => {
                      setTasks((previous) =>
                        previous.map((task) =>
                          selected.has(task.id) && !task.done ? { ...task, done: true } : task,
                        ),
                      );
                      setSelected(new Set());
                    }}
                  >
                    批量标记完成
                  </Button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function TaskListScenario() {
  const [narrow, setNarrow] = useState(false);
  return (
    <>
      <div className="mb-2 flex justify-end">
        <Button
          size="sm"
          variant={narrow ? 'selected' : 'outline'}
          aria-pressed={narrow}
          onClick={() => setNarrow((previous) => !previous)}
        >
          窄容器
        </Button>
      </div>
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
    </>
  );
}
