import {
  CircleAlert,
  CircleX,
  LoaderCircle,
  TaskCircle,
  TaskCircleCheck,
  TaskEye,
} from '@batonai/ui/icons';
import { memo } from 'react';
import type { IssueStatusCategory } from '../../task-board/task-board.interface';

export interface IssueStatusIconProps {
  readonly statusKey: string;
  readonly category?: IssueStatusCategory;
  readonly size?: number;
}

export const IssueStatusIcon = memo(function IssueStatusIcon({
  statusKey,
  category,
  size = 14,
}: IssueStatusIconProps) {
  if (category === 'done' || statusKey === 'done') {
    return (
      <TaskCircleCheck
        size={size}
        aria-hidden="true"
        className="shrink-0 text-success-foreground"
      />
    );
  }
  if (category === 'closed' || statusKey === 'cancelled') {
    return <CircleX size={size} aria-hidden="true" className="shrink-0 text-muted-foreground" />;
  }
  if (statusKey === 'in_review') {
    return <TaskEye size={size} aria-hidden="true" className="shrink-0 text-accent" />;
  }
  if (statusKey === 'blocked') {
    return <CircleAlert size={size} aria-hidden="true" className="shrink-0 text-destructive" />;
  }
  if (category === 'started' || statusKey === 'in_progress') {
    return (
      <LoaderCircle size={size} aria-hidden="true" className="shrink-0 text-task-status-active" />
    );
  }
  if (statusKey === 'backlog') {
    return (
      <TaskCircle
        strokeDasharray="3 3"
        size={size}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
    );
  }
  return <TaskCircle size={size} aria-hidden="true" className="shrink-0 text-muted-foreground" />;
});
