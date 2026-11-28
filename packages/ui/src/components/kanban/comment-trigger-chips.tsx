import { memo, type ReactNode } from 'react';
import { ChevronDown } from '../../icons';
import { Badge } from '../badge/badge';

export interface CommentTriggerChipsProps {
  readonly label: string;
  readonly visible?: boolean;
  readonly icon?: ReactNode;
}

/** Passive confirmation of the comment's server-defined execution behavior. */
export const CommentTriggerChips = memo(function CommentTriggerChips({
  label,
  icon,
  visible = true,
}: CommentTriggerChipsProps) {
  if (!visible) {
    return null;
  }
  return (
    <Badge
      size="xs"
      variant="info"
      className="h-6 gap-1.5 rounded-md pl-2 pr-1.75 text-task-chip font-medium ring-shadow-working"
      role="status"
    >
      {icon}
      {label}
      <ChevronDown size={12} aria-hidden="true" />
    </Badge>
  );
});
