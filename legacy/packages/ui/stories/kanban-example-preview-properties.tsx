import { usePersistCallback } from '@batonai/ui';
import { Badge, Button, DropdownMenu } from '@batonai/ui/components';
import { CalendarDays, Circle, Folder, KanbanPriorityIcon, User } from '@batonai/ui/icons';
import { memo } from 'react';
import {
  columns,
  dateLabel,
  type ExampleTask,
  priorities,
  priorityFor,
  priorityLabel,
  projects,
} from './kanban-example-data';
import { KanbanExamplePicker } from './kanban-example-picker';

const labels = ['本地服务', '稳定性', '体验', '无障碍', '智能体'];

interface KanbanExamplePreviewPropertiesProps {
  task: ExampleTask;
  readOnly: boolean;
  onChange: (patch: Partial<ExampleTask>) => void;
}

export const KanbanExamplePreviewProperties = memo(function KanbanExamplePreviewProperties({
  task,
  readOnly,
  onChange,
}: KanbanExamplePreviewPropertiesProps) {
  const priority = priorityFor(task);
  const changePriority = usePersistCallback((value: string | undefined) => {
    const selected = priorities.find(({ id }) => id === value);
    if (selected) {
      onChange({ priority: selected.id });
    }
  });
  const changeAssignee = usePersistCallback((assignee: string | undefined) =>
    onChange({ assignee }),
  );
  const status = columns.find(({ id }) => id === task.column)?.label;
  const activeLabels = task.labels ?? [];

  if (readOnly) {
    return (
      <>
        <Badge variant="outline">
          <Circle size={12} aria-hidden="true" />
          {status}
        </Badge>
        <Badge variant="outline">
          <KanbanPriorityIcon priority={priority} />
          {priorityLabel(priority)}
        </Badge>
        <Badge variant="outline">
          <User size={12} aria-hidden="true" />
          {task.assignee ?? '未分配'}
        </Badge>
        <Badge variant="outline">
          <Folder size={12} aria-hidden="true" />
          {task.project ?? '无项目'}
        </Badge>
        {task.start && <Badge variant="outline">{dateLabel(task.start)}</Badge>}
        {task.due && <Badge variant="outline">{dateLabel(task.due)}</Badge>}
        {activeLabels.map((label) => (
          <Badge variant="secondary" key={label}>
            {label}
          </Badge>
        ))}
      </>
    );
  }

  return (
    <>
      <DropdownMenu
        items={columns.map(({ id, label }) => ({
          id,
          label,
          type: 'checkbox',
          checked: id === task.column,
          onCheckedChange: () => onChange({ column: id }),
        }))}
        trigger={
          <Button size="xs" variant="outline" aria-label={`设置状态，${status}`}>
            <Circle aria-hidden="true" />
            {status}
          </Button>
        }
      />
      <KanbanExamplePicker
        field="priority"
        value={priority}
        onChange={changePriority}
        trigger={
          <Button size="xs" variant="outline" aria-label={`设置优先级，${priorityLabel(priority)}`}>
            <KanbanPriorityIcon priority={priority} />
            {priorityLabel(priority)}
          </Button>
        }
      />
      <KanbanExamplePicker
        field="assignee"
        value={task.assignee}
        onChange={changeAssignee}
        trigger={
          <Button
            size="xs"
            variant="outline"
            aria-label={`设置负责人，${task.assignee ?? '未分配'}`}
          >
            {task.assignee ?? '未分配'}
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
          <Button size="xs" variant="outline" aria-label={`设置项目，${task.project ?? '无项目'}`}>
            <Folder aria-hidden="true" />
            {task.project ?? '无项目'}
          </Button>
        }
      />
      {(['start', 'due'] as const).map((field) => {
        const date = task[field];
        if (!date && field === 'start') {
          return null;
        }
        return (
          <KanbanExamplePicker
            key={field}
            field={field}
            value={date}
            onChange={(value) => onChange({ [field]: value })}
            trigger={
              <Button size="xs" variant="outline">
                <CalendarDays aria-hidden="true" />
                {date ? dateLabel(date) : '截止日期'}
              </Button>
            }
          />
        );
      })}
      <DropdownMenu
        items={labels.map((label) => ({
          id: label,
          label,
          type: 'checkbox',
          checked: activeLabels.includes(label),
          onCheckedChange: (checked) =>
            onChange({
              labels: checked
                ? [...activeLabels, label]
                : activeLabels.filter((value) => value !== label),
            }),
        }))}
        trigger={
          <Button
            size="xs"
            variant="outline"
            aria-label={`设置标签，${activeLabels.join('、') || '添加标签'}`}
          >
            {activeLabels.length ? activeLabels.join('、') : '添加标签'}
          </Button>
        }
      />
    </>
  );
});
