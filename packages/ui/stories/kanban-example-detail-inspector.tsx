import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  Collapsible,
  Command,
  DropdownMenu,
  PropertyList,
  PropertyRow,
} from '@batonai/ui/components';
import {
  CalendarDays,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleX,
  Folder,
  KanbanPriorityIcon,
  Plus,
  User,
} from '@batonai/ui/icons';
import { memo, useMemo, useState } from 'react';
import {
  columns,
  type ExampleTask,
  people,
  priorities,
  priorityFor,
  projects,
} from './kanban-example-data';
import { KanbanExampleDetailProperty } from './kanban-example-detail-property';
import { KanbanExampleDetailRelated } from './kanban-example-detail-related';

type OptionalField = 'start' | 'due' | 'labels';
const extraFields = { start: '开始日期', due: '截止日期', labels: '标签' } as const;
const statusIcons = {
  backlog: CircleDashed,
  planned: Circle,
  doing: CircleDot,
  review: CircleCheck,
  blocked: CircleX,
  done: CircleCheck,
  cancelled: CircleX,
};
const taskLabelOptions = ['本地服务', '稳定性', '体验', '无障碍', '智能体'].map((label) => ({
  value: label,
  label,
}));
const statusOptions = columns.map(({ id, label }) => {
  const Icon = statusIcons[id as keyof typeof statusIcons] ?? Circle;
  return { value: id, label, icon: <Icon aria-hidden="true" /> };
});
const priorityOptions = priorities.map(({ id, label }) => ({
  value: id,
  label,
  icon: <KanbanPriorityIcon priority={id} />,
}));
const assigneeOptions = [
  { value: '', label: '未分配', icon: <User aria-hidden="true" /> },
  ...people.map((person) => ({ value: person, label: person })),
];
const projectOptions = [
  { value: '', label: '无项目' },
  ...projects.map((project) => ({ value: project, label: project })),
];

interface KanbanExampleDetailInspectorProps {
  task: ExampleTask;
  readOnly: boolean;
  onChange: (patch: Partial<ExampleTask>) => void;
}

export const KanbanExampleDetailInspector = memo(function KanbanExampleDetailInspector({
  task,
  readOnly,
  onChange,
}: KanbanExampleDetailInspectorProps) {
  const [shown, setShown] = useState<readonly OptionalField[]>([]);
  const priority = priorityFor(task);
  const status = statusOptions.find((option) => option.value === task.column);
  const labels = task.labels ?? [];
  const show = (field: OptionalField) => Boolean(task[field]?.length) || shown.includes(field);
  const setStatus = usePersistCallback((column?: string) => {
    if (column) {
      onChange({ column });
    }
  });
  const setPriority = usePersistCallback((value?: string) => {
    const choice = priorities.find(({ id }) => id === value);
    if (choice) {
      onChange({ priority: choice.id });
    }
  });
  const setAssignee = usePersistCallback((assignee?: string) => onChange({ assignee }));
  const setProject = usePersistCallback((project?: string) => onChange({ project }));
  const fieldsToAdd = (Object.keys(extraFields) as OptionalField[]).filter((field) => !show(field));
  const addFieldItems = fieldsToAdd.map((field) => ({
    id: field,
    label: extraFields[field],
    onSelect: () => setShown((previous) => [...previous, field]),
  }));
  const labelValue = useMemo(() => (labels.length ? labels.join('、') : undefined), [labels]);
  const setLabel = (selected: string) =>
    onChange({
      labels: labels.includes(selected)
        ? labels.filter((label) => label !== selected)
        : [...labels, selected],
    });

  return (
    <div className="space-y-4" data-slot="kanban-detail-properties">
      <Collapsible appearance="plain" title="属性" defaultOpen>
        <PropertyList density="compact">
          <KanbanExampleDetailProperty
            label="状态"
            value={task.column}
            icon={status?.icon}
            options={statusOptions}
            readOnly={readOnly}
            onChange={setStatus}
          />
          <KanbanExampleDetailProperty
            label="负责人"
            value={task.assignee}
            options={assigneeOptions}
            kind="search"
            readOnly={readOnly}
            onChange={setAssignee}
          />
          <KanbanExampleDetailProperty
            label="项目"
            value={task.project}
            icon={<Folder aria-hidden="true" />}
            options={projectOptions}
            kind="search"
            readOnly={readOnly}
            onChange={setProject}
          />
          <KanbanExampleDetailProperty
            label="优先级"
            value={priority}
            icon={<KanbanPriorityIcon priority={priority} />}
            options={priorityOptions}
            readOnly={readOnly}
            onChange={setPriority}
          />
          {(['start', 'due'] as const).filter(show).map((field) => (
            <KanbanExampleDetailProperty
              key={field}
              label={extraFields[field]}
              value={task[field]}
              icon={<CalendarDays aria-hidden="true" />}
              kind="date"
              readOnly={readOnly}
              onChange={(value) => onChange({ [field]: value })}
            />
          ))}
          {show('labels') && (
            <PropertyRow
              label="标签"
              value={labelValue}
              density="compact"
              readOnly={readOnly}
              editor={({ close }) => (
                <div className="w-63.5">
                  <Command
                    label="搜索标签"
                    options={taskLabelOptions}
                    selectedValues={labels}
                    onSelect={(label) => {
                      setLabel(label);
                      close();
                    }}
                  />
                </div>
              )}
            />
          )}
        </PropertyList>
        {!readOnly && fieldsToAdd.length > 0 && (
          <DropdownMenu
            items={addFieldItems}
            trigger={
              <Button size="xs" variant="ghost">
                <Plus aria-hidden="true" />
                添加字段
              </Button>
            }
          />
        )}
      </Collapsible>
      <KanbanExampleDetailRelated task={task} />
    </div>
  );
});
