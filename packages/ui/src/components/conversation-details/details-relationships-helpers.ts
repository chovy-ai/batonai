import type {
  ConversationDetailsPanelLabels,
  DetailsSubtaskItem,
} from './conversation-details-types';

export const FINISHED_SUBTASK_STATUSES = new Set<DetailsSubtaskItem['status']>([
  'completed',
  'failed',
  'interrupted',
  'cancelled',
]);

export function isSubtaskWaiting(task: DetailsSubtaskItem): boolean {
  return (
    Boolean(task.waiting) ||
    task.status === 'waiting_approval' ||
    task.status === 'waiting_answer' ||
    task.status === 'waiting_parent'
  );
}

export function resolveSubtaskStatusDotClass(
  status: DetailsSubtaskItem['status'] | null | undefined,
  waiting = false,
): string {
  if (
    waiting ||
    status === 'waiting_approval' ||
    status === 'waiting_answer' ||
    status === 'waiting_parent'
  ) {
    return 'bg-warning';
  }
  switch (status) {
    case 'running':
    case 'queued':
      return 'bg-info';
    case 'failed':
      return 'bg-destructive';
    case 'completed':
      return 'bg-success';
    default:
      return 'bg-muted-foreground/45';
  }
}

export function resolveSubtaskStatusLabel(
  status: DetailsSubtaskItem['status'],
  labels: ConversationDetailsPanelLabels,
  waiting = false,
): string {
  if (waiting) {
    return labels.waitingBadge ?? labels.statusWaiting ?? 'Waiting';
  }
  switch (status) {
    case 'running':
      return labels.statusRunning ?? 'Running';
    case 'queued':
      return labels.statusQueued ?? 'Queued';
    case 'waiting_approval':
    case 'waiting_answer':
    case 'waiting_parent':
      return labels.waitingBadge ?? labels.statusWaiting ?? 'Waiting';
    case 'completed':
      return labels.statusDone ?? 'Done';
    case 'failed':
      return labels.statusFailed ?? 'Failed';
    case 'interrupted':
    case 'cancelled':
      return labels.statusStopped ?? 'Stopped';
  }
}
