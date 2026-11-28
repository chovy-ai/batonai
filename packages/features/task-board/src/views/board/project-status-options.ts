import type { ProjectStatus } from '../../task-board/task-board.interface';

export const PROJECT_STATUSES: readonly {
  readonly value: ProjectStatus;
  readonly key:
    | 'projectStatusActive'
    | 'projectStatusPlanned'
    | 'projectStatusPaused'
    | 'projectStatusCompleted'
    | 'projectStatusBacklog'
    | 'projectStatusCancelled';
}[] = [
  { value: 'active', key: 'projectStatusActive' },
  { value: 'planned', key: 'projectStatusPlanned' },
  { value: 'paused', key: 'projectStatusPaused' },
  { value: 'completed', key: 'projectStatusCompleted' },
  { value: 'backlog', key: 'projectStatusBacklog' },
  { value: 'cancelled', key: 'projectStatusCancelled' },
];
