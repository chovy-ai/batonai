import { Avatar, Button } from '@batonai/ui/components';
import { memo } from 'react';
import { KanbanExamplePicker } from './kanban-example-picker';

interface KanbanExampleCardAssigneeProps {
  id: string;
  assignee: string;
  iconOnly: boolean;
  readOnly: boolean;
  onChange: (assignee: string | undefined) => void;
}

export const KanbanExampleCardAssignee = memo(function KanbanExampleCardAssignee({
  id,
  assignee,
  iconOnly,
  readOnly,
  onChange,
}: KanbanExampleCardAssigneeProps) {
  const value = (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <Avatar name={assignee} fallback={assignee[0]} size="sm" decorative />
      <span className={iconOnly ? 'sr-only' : 'truncate'}>{assignee}</span>
    </span>
  );

  if (readOnly) {
    return value;
  }

  return (
    <KanbanExamplePicker
      field="assignee"
      value={assignee}
      onChange={onChange}
      trigger={
        <Button
          size="xs"
          variant="ghost"
          aria-label={`${iconOnly ? assignee : `${assignee[0]} ${assignee}`}，更改负责人 ${id}`}
        >
          {value}
        </Button>
      }
    />
  );
});
