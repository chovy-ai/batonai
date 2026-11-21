import { usePersistCallback } from '@batonai/ui';
import { Button, KanbanTaskDetail } from '@batonai/ui/components';
import { Ellipsis, Pin } from '@batonai/ui/icons';
import { memo, useState } from 'react';
import { KanbanExampleActions } from './kanban-example-actions';
import type { TaskDraft } from './kanban-example-create';
import type { ExampleTask } from './kanban-example-data';
import { KanbanExampleDetailActivity } from './kanban-example-detail-activity';
import { KanbanExampleDetailDocumentTools } from './kanban-example-detail-document-tools';
import { KanbanExampleDetailEditor } from './kanban-example-detail-editor';
import { KanbanExampleDetailInspector } from './kanban-example-detail-inspector';
import { KanbanExampleDetailSubtasks } from './kanban-example-detail-subtasks';

interface KanbanExampleDetailProps {
  id: string;
  task?: ExampleTask;
  tasks: readonly ExampleTask[];
  readOnly: boolean;
  author?: string;
  onBack: () => void;
  onOpen: (id: string) => void;
  onCreate: (draft: TaskDraft) => void;
  onChange: (id: string, patch: Partial<ExampleTask>) => void;
  onComment: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onAddSubtask: (title: string, task: ExampleTask) => void;
}

const emptyComments: readonly string[] = [];

export const KanbanExampleDetail = memo(function KanbanExampleDetail({
  id,
  task,
  tasks,
  readOnly,
  author = '本地用户',
  onBack,
  onOpen,
  onCreate,
  onChange,
  onComment,
  onDelete,
  onAddSubtask,
}: KanbanExampleDetailProps) {
  const [pinnedTasks, setPinnedTasks] = useState<readonly string[]>([]);
  const change = usePersistCallback((patch: Partial<ExampleTask>) => onChange(id, patch));
  const changeTitle = usePersistCallback((title: string) => change({ title }));
  const changeDescription = usePersistCallback((description: string) => change({ description }));
  const comment = usePersistCallback((text: string) => onComment(id, text));
  const togglePin = usePersistCallback(() =>
    setPinnedTasks((previous) =>
      previous.includes(id) ? previous.filter((entry) => entry !== id) : [...previous, id],
    ),
  );
  const open = usePersistCallback(() => onOpen(id));

  if (!task) {
    return <KanbanTaskDetail identifier={id} state="missing" onBack={onBack} />;
  }

  const pinned = pinnedTasks.includes(id);
  return (
    <KanbanTaskDetail
      identifier={id}
      title={task.title}
      state="ready"
      onBack={onBack}
      inspector={
        <KanbanExampleDetailInspector key={id} task={task} readOnly={readOnly} onChange={change} />
      }
      actions={
        !readOnly && (
          <>
            <Button
              size="icon-sm"
              variant={pinned ? 'selected' : 'ghost'}
              aria-label={pinned ? '取消固定任务' : '固定任务'}
              aria-pressed={pinned}
              onClick={togglePin}
            >
              <Pin aria-hidden="true" />
            </Button>
            <KanbanExampleActions
              task={task}
              taskOptions={tasks}
              readOnly={readOnly}
              onOpen={open}
              onUpdate={change}
              onAddSubtask={onAddSubtask}
              onDelete={onDelete}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label="更多任务操作">
                  <Ellipsis aria-hidden="true" />
                </Button>
              }
            />
          </>
        )
      }
    >
      <div key={id}>
        <div className="space-y-5 [&_[data-slot=kanban-document-tools]]:mt-2">
          <KanbanExampleDetailEditor
            kind="title"
            value={task.title}
            readOnly={readOnly}
            onSave={changeTitle}
          />
          <KanbanExampleDetailEditor
            kind="description"
            value={task.description ?? ''}
            readOnly={readOnly}
            onSave={changeDescription}
          />
          <KanbanExampleDetailDocumentTools task={task} readOnly={readOnly} onChange={change} />
        </div>
        <div className="mt-5">
          <KanbanExampleDetailSubtasks
            task={task}
            tasks={tasks}
            readOnly={readOnly}
            onOpen={onOpen}
            onCreate={onCreate}
          />
        </div>
        <div className="mt-8">
          <KanbanExampleDetailActivity
            comments={task.comments ?? emptyComments}
            readOnly={readOnly}
            author={author}
            onComment={comment}
          />
        </div>
      </div>
    </KanbanTaskDetail>
  );
});
