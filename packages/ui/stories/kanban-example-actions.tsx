import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  Calendar,
  Command,
  ContextMenu,
  Dialog,
  DropdownMenu,
  Input,
  Tooltip,
} from '@batonai/ui/components';
import { Ellipsis } from '@batonai/ui/icons';
import { type ComponentProps, type FormEvent, memo, type ReactElement, useState } from 'react';
import { dateValue, type ExampleTask } from './kanban-example-data';
import { type TaskEditor, taskActions } from './kanban-example-task-actions';

interface KanbanExampleActionsProps {
  task: ExampleTask;
  taskOptions: readonly ExampleTask[];
  readOnly: boolean;
  renderCard?: (actions: ReactElement) => ReactElement;
  trigger?: ReactElement;
  onOpen: () => void;
  onPreview?: () => void;
  onUpdate: (patch: Partial<ExampleTask>) => void;
  onAddSubtask: (title: string, parent: ExampleTask) => void;
  onDelete: (id: string) => void;
}

function CardActionsTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Tooltip content="任务操作">
      <Button variant="ghost" size="icon-xs" {...props}>
        <Ellipsis aria-hidden="true" className="text-muted-foreground" />
      </Button>
    </Tooltip>
  );
}

export const KanbanExampleActions = memo(function KanbanExampleActions({
  task,
  taskOptions,
  readOnly,
  renderCard,
  trigger,
  onOpen,
  onPreview,
  onUpdate,
  onAddSubtask,
  onDelete,
}: KanbanExampleActionsProps) {
  const [editor, setEditor] = useState<TaskEditor>();
  const [title, setTitle] = useState('');
  const close = usePersistCallback(() => setEditor(undefined));
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = title.trim();
    if (!value) {
      return;
    }
    if (editor === 'rename') {
      onUpdate({ title: value });
    }
    if (editor === 'subtask') {
      onAddSubtask(value, task);
    }
    close();
  });
  const items = taskActions(task, readOnly, onOpen, onPreview, onUpdate, (action) => {
    setTitle(action === 'rename' ? task.title : '');
    setEditor(action);
  });
  const dateField = editor === 'start' || editor === 'due' ? editor : undefined;
  const date = dateField && task[dateField];
  const selected = date ? new Date(`${date}T00:00:00`) : undefined;
  const menu = (
    <DropdownMenu
      items={items}
      width="wide"
      align="end"
      trigger={trigger ?? <CardActionsTrigger aria-label={`任务操作 ${task.id}`} />}
    />
  );

  return (
    <>
      {renderCard ? (
        <ContextMenu items={items} width="wide">
          {renderCard(menu)}
        </ContextMenu>
      ) : (
        menu
      )}
      {editor === 'parent' && (
        <Dialog title="设置父任务" open onOpenChange={close}>
          <Command
            label="查找父任务"
            placeholder="搜索任务…"
            selectedValue={task.parent ?? ''}
            options={taskOptions
              .filter(({ id }) => id !== task.id)
              .map(({ id, title }) => ({ value: id, label: title, description: id }))}
            onSelect={(parent) => {
              onUpdate({ parent });
              close();
            }}
          />
        </Dialog>
      )}
      {dateField && (
        <Dialog
          title={dateField === 'start' ? '设置开始日期' : '设置截止日期'}
          open
          onOpenChange={close}
        >
          <Calendar
            mode="single"
            defaultMonth={selected}
            selected={selected}
            onSelect={(value) => {
              onUpdate({ [dateField]: value ? dateValue(value) : undefined });
              close();
            }}
          />
        </Dialog>
      )}
      {(editor === 'rename' || editor === 'subtask') && (
        <Dialog title={editor === 'rename' ? '重命名任务' : '创建子任务'} open onOpenChange={close}>
          <form onSubmit={submit} className="grid gap-3">
            <Input
              aria-label="任务标题"
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
            />
            <div className="justify-self-end">
              <Button type="submit" size="sm" disabled={!title.trim()}>
                保存
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {editor === 'delete' && (
        <Dialog
          title="删除任务"
          description={task.title}
          open
          onOpenChange={close}
          footer={
            <>
              <Button variant="ghost" onClick={close}>
                取消
              </Button>
              <Button variant="destructive" onClick={() => onDelete(task.id)}>
                删除
              </Button>
            </>
          }
        >
          <p className="text-body">确定删除这条任务？</p>
        </Dialog>
      )}
    </>
  );
});
