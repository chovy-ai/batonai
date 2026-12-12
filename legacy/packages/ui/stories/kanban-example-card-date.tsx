import { usePersistCallback } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { CalendarDays } from '@batonai/ui/icons';
import { memo } from 'react';
import { dateLabel, dateValue, type ExampleTask } from './kanban-example-data';
import { KanbanExamplePicker } from './kanban-example-picker';

interface KanbanExampleCardDateProps {
  field: 'start' | 'due';
  task: ExampleTask;
  readOnly: boolean;
  onUpdate: (patch: Partial<ExampleTask>) => void;
}

export const KanbanExampleCardDate = memo(function KanbanExampleCardDate({
  field,
  task,
  readOnly,
  onUpdate,
}: KanbanExampleCardDateProps) {
  const onChange = usePersistCallback((value: string | undefined) => onUpdate({ [field]: value }));
  const date = task[field];
  if (!date) {
    return null;
  }
  const label = field === 'start' ? '开始日期' : '截止日期';
  const value = dateLabel(date);
  const overdue = field === 'due' && date < dateValue(new Date()) && task.column !== 'done';
  const content = (
    <span className={overdue ? 'text-destructive' : 'text-kanban-muted'}>{value}</span>
  );

  return readOnly ? (
    <span className="inline-flex items-center gap-1" aria-label={`${label} ${value}`} role="img">
      <CalendarDays size={12} aria-hidden="true" />
      {content}
    </span>
  ) : (
    <KanbanExamplePicker
      field={field}
      value={date}
      onChange={onChange}
      trigger={
        <Button size="inline" variant="ghost" aria-label={`${value}，更改${label} ${task.id}`}>
          <CalendarDays aria-hidden="true" />
          {content}
        </Button>
      }
    />
  );
});
