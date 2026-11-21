import { usePersistCallback } from '@batonai/ui';
import { Button, RunStatusIcon } from '@batonai/ui/components';
import { Circle, CircleCheck } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import { KanbanExampleCreate, type TaskDraft } from './kanban-example-create';
import { columns, type ExampleTask } from './kanban-example-data';

interface KanbanExampleDetailSubtasksProps {
  task: ExampleTask;
  tasks: readonly ExampleTask[];
  readOnly: boolean;
  onOpen: (id: string) => void;
  onCreate: (draft: TaskDraft) => void;
}

export const KanbanExampleDetailSubtasks = memo(function KanbanExampleDetailSubtasks({
  task,
  tasks,
  readOnly,
  onOpen,
  onCreate,
}: KanbanExampleDetailSubtasksProps) {
  const children = tasks.filter((child) => child.parent === task.id);
  const parent = tasks.find((entry) => entry.id === task.parent);
  const openParent = usePersistCallback(() => {
    if (parent) {
      onOpen(parent.id);
    }
  });
  const column = columns.find(({ id }) => id === task.column) ?? { id: task.column, label: '待办' };
  const defaults = useMemo(
    () => ({
      parent: task.id,
      assignee: task.assignee,
      project: task.project,
    }),
    [task.id, task.assignee, task.project],
  );
  if (!parent && children.length === 0 && readOnly) {
    return null;
  }

  return (
    <section aria-label="子任务">
      {parent && (
        <div className="mb-2 text-muted-foreground">
          <Button variant="ghost" size="xs" onClick={openParent}>
            父任务 {parent.id} {parent.title}
          </Button>
        </div>
      )}
      {children.length > 0 && (
        <>
          <div className="flex items-center justify-between pb-2">
            <h2 className="text-label font-medium">子任务</h2>
            <span className="text-caption text-muted-foreground">
              {children.filter(({ column }) => column === 'done').length} / {children.length}
            </span>
          </div>
          <ul className="divide-y divide-border border-y border-border">
            {children.map((child) => (
              <li
                key={child.id}
                className="flex min-h-9 items-center gap-2 text-label [&>button]:min-w-0 [&>button]:flex-1 [&>button]:justify-start"
              >
                <Button size="sm" variant="ghost" onClick={() => onOpen(child.id)}>
                  {child.column === 'done' ? (
                    <CircleCheck aria-hidden="true" />
                  ) : (
                    <Circle aria-hidden="true" />
                  )}
                  <span className="shrink-0 text-caption text-muted-foreground">{child.id}</span>
                  <span className="truncate">{child.title}</span>
                </Button>
                {child.activity && <RunStatusIcon status={child.activity} />}
              </li>
            ))}
          </ul>
        </>
      )}
      {!readOnly && (
        <div className={children.length ? 'mt-2' : undefined}>
          <KanbanExampleCreate
            column={column}
            mode="subtask"
            taskOptions={tasks}
            defaults={defaults}
            onCreate={onCreate}
          />
        </div>
      )}
    </section>
  );
});
