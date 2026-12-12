import { usePersistCallback } from '@batonai/ui';
import { Avatar, Button, Command, Popover } from '@batonai/ui/components';
import { Check, KanbanPriorityIcon, User } from '@batonai/ui/icons';
import { memo, type ReactElement, useState } from 'react';
import { people, priorities, type TaskPriority } from './kanban-example-data';
import { KanbanExampleDateOptions } from './kanban-example-date-options';

interface KanbanExamplePickerProps {
  field: 'priority' | 'assignee' | 'start' | 'due';
  value?: string;
  trigger: ReactElement;
  onChange: (value: string | undefined) => void;
}

const labels = {
  priority: '优先级',
  assignee: '负责人',
  start: '开始日期',
  due: '截止日期',
};
const assigneeOptions = [
  { value: 'none', label: '未分配', icon: <User aria-hidden="true" /> },
  ...people.map((person) => ({
    value: person,
    label: person,
    icon: <Avatar name={person} fallback={person[0]} size="sm" decorative />,
  })),
];

export const KanbanExamplePicker = memo(function KanbanExamplePicker({
  field,
  value,
  trigger,
  onChange,
}: KanbanExamplePickerProps) {
  const [open, setOpen] = useState(false);
  const select = usePersistCallback((next: string | undefined) => {
    onChange(next);
    setOpen(false);
  });
  const selectPerson = usePersistCallback((next: string) =>
    select(next === 'none' ? undefined : next),
  );
  const label = labels[field];

  return (
    <Popover
      label={label}
      align={field === 'priority' ? 'end' : 'start'}
      sideOffset={field === 'priority' ? 0 : 4}
      trigger={trigger}
      padding="none"
      open={open}
      onOpenChange={setOpen}
    >
      {field === 'priority' ? (
        <div className="grid w-43.5 gap-0.5 p-1 [&>button]:h-7.5 [&>button]:justify-start [&>button]:gap-2 [&>button]:px-2">
          {priorities.map(({ id, label: name }) => (
            <Button
              key={id}
              variant="ghost"
              size="xs"
              aria-pressed={id === (value as TaskPriority | undefined)}
              onClick={() => select(id)}
            >
              <KanbanPriorityIcon priority={id} />
              <span className="flex-1 text-left">{name}</span>
              {id === value && <Check aria-hidden="true" />}
            </Button>
          ))}
        </div>
      ) : field === 'assignee' ? (
        <div className="w-63.5">
          <Command
            options={assigneeOptions}
            label="搜索负责人"
            placeholder="搜索成员或智能体"
            selectedValue={value ?? 'none'}
            onSelect={selectPerson}
          />
        </div>
      ) : (
        <KanbanExampleDateOptions label={label} value={value} onSelect={select} />
      )}
    </Popover>
  );
});
