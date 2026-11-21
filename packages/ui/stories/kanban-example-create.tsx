import { usePersistCallback } from '@batonai/ui';
import { Button, Dialog, Input, Switch, Textarea, Tooltip } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { type ComponentProps, type FormEvent, memo, useId, useState } from 'react';
import { KanbanExampleCreateFields } from './kanban-example-create-fields';
import type { ExampleTask } from './kanban-example-data';

export type TaskDraft = Pick<
  ExampleTask,
  'title' | 'description' | 'column' | 'priority' | 'assignee' | 'project' | 'parent' | 'labels'
>;

interface KanbanExampleCreateProps {
  column: { id: string; label: string };
  lane?: string;
  mode?: 'column' | 'subtask';
  defaults?: Partial<ExampleTask>;
  taskOptions: readonly ExampleTask[];
  onCreate: (draft: TaskDraft) => void;
}

export const KanbanExampleCreate = memo(function KanbanExampleCreate({
  column,
  lane,
  mode = 'column',
  defaults,
  taskOptions,
  onCreate,
}: KanbanExampleCreateProps) {
  const [open, setOpen] = useState(false);
  const againId = useId();
  const formId = useId();
  const [again, setAgain] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>({ title: '', column: column.id });
  const isSubtask = mode === 'subtask';
  const label = isSubtask
    ? '添加子任务'
    : `新建任务（${lane ? `${column.label}，${lane}` : column.label}）`;
  const initialize = () => ({
    title: '',
    description: '',
    column: column.id,
    priority: defaults?.priority ?? ('none' as const),
    assignee: defaults?.assignee,
    project: defaults?.project,
    parent: defaults?.parent,
  });
  const update = usePersistCallback((patch: Partial<TaskDraft>) =>
    setDraft((value) => ({ ...value, ...patch })),
  );
  const changeOpen = usePersistCallback((next: boolean) => {
    if (next) {
      setDraft(initialize());
      setAgain(false);
    }
    setOpen(next);
  });
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) {
      return;
    }
    onCreate({ ...draft, title, description: draft.description?.trim() || undefined });
    if (again) {
      update({ title: '', description: '' });
      event.currentTarget.querySelector('input')?.focus();
    } else {
      setOpen(false);
    }
  });

  return (
    <Dialog
      title={isSubtask ? '新建子任务' : '新建任务'}
      description="手动创建"
      width="wide"
      backdrop="blur"
      open={open}
      onOpenChange={changeOpen}
      footer={
        <>
          <label htmlFor={againId} className="flex items-center gap-1.5 text-caption">
            <Switch size="compact" id={againId} checked={again} onCheckedChange={setAgain} />
            继续创建
          </label>
          <Button size="sm" type="submit" form={formId} disabled={!draft.title.trim()}>
            创建任务
          </Button>
        </>
      }
      trigger={
        isSubtask ? (
          <Button variant="ghost" size="xs">
            <Plus aria-hidden="true" />
            {label}
          </Button>
        ) : (
          <CreateTrigger aria-label={label} />
        )
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        className="grid min-h-[231px] grid-rows-[auto_1fr_auto] gap-1 pb-1 font-kanban"
      >
        <Input
          appearance="plain"
          aria-label="任务标题"
          placeholder="任务标题"
          value={draft.title}
          onChange={(event) => update({ title: event.currentTarget.value })}
        />
        <Textarea
          variant="plain"
          aria-label="任务描述"
          placeholder="添加描述…"
          rows={5}
          value={draft.description ?? ''}
          onChange={(event) => update({ description: event.currentTarget.value })}
        />
        <KanbanExampleCreateFields draft={draft} taskOptions={taskOptions} onChange={update} />
      </form>
    </Dialog>
  );
});

function CreateTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Tooltip content="新建任务">
      <Button variant="ghost" size="icon-sm" {...props}>
        <Plus aria-hidden="true" className="text-muted-foreground" />
      </Button>
    </Tooltip>
  );
}
