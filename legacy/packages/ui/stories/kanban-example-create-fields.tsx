import { Button, DropdownMenu } from '@batonai/ui/components';
import { Circle, Folder, KanbanPriorityIcon, User } from '@batonai/ui/icons';
import { memo } from 'react';
import type { TaskDraft } from './kanban-example-create';
import {
  columns,
  type ExampleTask,
  priorityLabel,
  projects,
  type TaskPriority,
} from './kanban-example-data';
import { KanbanExamplePicker } from './kanban-example-picker';

interface KanbanExampleCreateFieldsProps {
  draft: TaskDraft;
  taskOptions: readonly ExampleTask[];
  onChange: (patch: Partial<TaskDraft>) => void;
}

export const KanbanExampleCreateFields = memo(function KanbanExampleCreateFields({
  draft,
  taskOptions,
  onChange,
}: KanbanExampleCreateFieldsProps) {
  const priority = draft.priority ?? 'none';
  const status = columns.find(({ id }) => id === draft.column)?.label ?? '状态';
  const tags = draft.labels?.join('、') || '添加标签';
  return (
    <div className="flex flex-wrap gap-1.5">
      <DropdownMenu
        items={columns.map((status) => ({
          id: status.id,
          type: 'checkbox',
          label: status.label,
          checked: status.id === draft.column,
          onCheckedChange: () => onChange({ column: status.id }),
        }))}
        trigger={
          <Button size="xs" variant="outline" aria-label={`任务状态，${status}`}>
            <Circle aria-hidden="true" />
            {status}
          </Button>
        }
      />
      <KanbanExamplePicker
        field="priority"
        value={priority}
        onChange={(value) => onChange({ priority: value as TaskPriority })}
        trigger={
          <Button size="xs" variant="outline" aria-label={`设置优先级，${priorityLabel(priority)}`}>
            <KanbanPriorityIcon priority={priority} />
            {priorityLabel(priority)}
          </Button>
        }
      />
      <KanbanExamplePicker
        field="assignee"
        value={draft.assignee}
        onChange={(assignee) => onChange({ assignee })}
        trigger={
          <Button
            size="xs"
            variant="outline"
            aria-label={`设置负责人，${draft.assignee ?? '未分配'}`}
          >
            <User aria-hidden="true" />
            {draft.assignee ?? '未分配'}
          </Button>
        }
      />
      <DropdownMenu
        items={[
          { id: 'none', label: '无项目', onSelect: () => onChange({ project: undefined }) },
          ...projects.map((project) => ({
            id: project,
            label: project,
            onSelect: () => onChange({ project }),
          })),
        ]}
        trigger={
          <Button size="xs" variant="outline" aria-label={`任务项目，${draft.project ?? '无项目'}`}>
            <Folder aria-hidden="true" />
            {draft.project ?? '无项目'}
          </Button>
        }
      />
      <DropdownMenu
        items={['本地服务', '稳定性', '体验', '无障碍', '智能体'].map((label) => ({
          id: label,
          type: 'checkbox',
          label,
          checked: draft.labels?.includes(label) ?? false,
          onCheckedChange: (checked) =>
            onChange({
              labels: checked
                ? [...(draft.labels ?? []), label]
                : draft.labels?.filter((item) => item !== label),
            }),
        }))}
        trigger={
          <Button size="xs" variant="outline" aria-label={`任务标签，${tags}`}>
            {tags}
          </Button>
        }
      />
      <DropdownMenu
        items={[
          { id: 'none', label: '无父任务', onSelect: () => onChange({ parent: undefined }) },
          ...taskOptions.map(({ id, title }) => ({
            id,
            label: title,
            onSelect: () => onChange({ parent: id }),
          })),
        ]}
        trigger={
          <Button
            size="xs"
            variant="outline"
            aria-label={`父任务，${draft.parent ?? '设置父任务'}`}
          >
            {draft.parent ?? '设置父任务'}
          </Button>
        }
      />
    </div>
  );
});
