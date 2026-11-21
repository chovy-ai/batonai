import { usePersistCallback } from '@batonai/ui';
import { Badge, Button, KanbanTaskCard, RunStatusIcon } from '@batonai/ui/components';
import { Folder, KanbanPriorityIcon, Link, ListChecks } from '@batonai/ui/icons';
import { memo } from 'react';
import { KanbanExampleActions } from './kanban-example-actions';
import { KanbanExampleCardAssignee } from './kanban-example-card-assignee';
import { KanbanExampleCardDate } from './kanban-example-card-date';
import {
  type CardProperties,
  type ExampleTask,
  priorityFor,
  priorityLabel,
  type TaskPriority,
} from './kanban-example-data';
import { KanbanExamplePicker } from './kanban-example-picker';

interface KanbanExampleCardProps {
  task: ExampleTask;
  taskOptions: readonly ExampleTask[];
  properties: CardProperties;
  active?: boolean;
  readOnly: boolean;
  onOpen: (id: string) => void;
  onPreview: (id: string) => void;
  onUpdate: (id: string, patch: Partial<ExampleTask>) => void;
  onAddSubtask: (title: string, parent: ExampleTask) => void;
  onDelete: (id: string) => void;
}

export const KanbanExampleCard = memo(function KanbanExampleCard({
  task,
  taskOptions,
  properties,
  active,
  readOnly,
  onOpen,
  onPreview,
  onUpdate,
  onAddSubtask,
  onDelete,
}: KanbanExampleCardProps) {
  const open = usePersistCallback(() => onOpen(task.id));
  const peek = usePersistCallback(() => onPreview(task.id));
  const update = usePersistCallback((patch: Partial<ExampleTask>) => onUpdate(task.id, patch));
  const setPriority = usePersistCallback((value: string | undefined) =>
    update({ priority: value as TaskPriority }),
  );
  const setAssignee = usePersistCallback((assignee: string | undefined) => update({ assignee }));
  const priority = priorityFor(task);
  const priorityIcon = <KanbanPriorityIcon priority={priority} />;
  const labels = properties.labels ? (task.labels ?? []) : [];
  const progress = properties.progress && task.progress;
  const project = properties.project && task.project;
  const pullRequest = properties.pullRequest && task.pullRequest;
  const dates = (['start', 'due'] as const).filter((field) => properties[field] && task[field]);
  const hasMetadata = dates.length > 0 || Boolean(progress);

  return (
    <KanbanExampleActions
      task={task}
      taskOptions={taskOptions}
      readOnly={readOnly}
      onOpen={open}
      onPreview={peek}
      onUpdate={update}
      onAddSubtask={onAddSubtask}
      onDelete={onDelete}
    >
      <div className="min-w-0 [&[data-state=open]_article]:border-foreground/15 [&[data-state=open]_article]:bg-muted/40">
        <KanbanTaskCard
          itemId={task.id}
          title={task.title}
          description={properties.description ? task.description : undefined}
          identifier={task.id}
          draggable={!readOnly}
          active={active}
          onOpen={open}
          onPreview={peek}
          priority={
            properties.priority &&
            priority !== 'none' && (
              <span className="grid size-5 shrink-0 place-items-center">
                {readOnly ? (
                  <span role="img" aria-label={priorityLabel(priority)}>
                    {priorityIcon}
                  </span>
                ) : (
                  <KanbanExamplePicker
                    field="priority"
                    value={priority}
                    onChange={setPriority}
                    trigger={
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`${priorityLabel(priority)}，更改优先级 ${task.id}`}
                      >
                        {priorityIcon}
                      </Button>
                    }
                  />
                )}
              </span>
            )
          }
          activity={task.activity && <RunStatusIcon status={task.activity} />}
          tags={
            (project || pullRequest || labels.length > 0) && (
              <>
                {project && (
                  <span className="inline-flex items-center gap-1">
                    <Folder className="size-3" aria-hidden="true" />
                    {project}
                  </span>
                )}
                {labels.slice(0, 2).map((label) => (
                  <Badge key={label} variant="secondary">
                    {label}
                  </Badge>
                ))}
                {labels.length > 2 && (
                  <Badge variant="outline" title={labels.slice(2).join('、')}>
                    +{labels.length - 2}
                  </Badge>
                )}
                {pullRequest && (
                  <span className="inline-flex items-center gap-1">
                    <Link className="size-3" aria-hidden="true" />
                    {pullRequest}
                  </span>
                )}
              </>
            )
          }
          assignee={
            properties.assignee &&
            task.assignee && (
              <KanbanExampleCardAssignee
                id={task.id}
                assignee={task.assignee}
                iconOnly={hasMetadata}
                readOnly={readOnly}
                onChange={setAssignee}
              />
            )
          }
          metadata={
            hasMetadata && (
              <>
                {dates.map((field) => (
                  <KanbanExampleCardDate
                    key={field}
                    field={field}
                    task={task}
                    readOnly={readOnly}
                    onUpdate={update}
                  />
                ))}
                {progress && (
                  <span className="inline-flex items-center gap-1">
                    <ListChecks className="size-3" aria-hidden="true" />
                    {progress}
                  </span>
                )}
              </>
            )
          }
        />
      </div>
    </KanbanExampleActions>
  );
});
