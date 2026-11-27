import type {
  Agent,
  Issue,
  IssueLabel,
  IssueStatus,
  IssueTask,
  IssueWorktreeStatus,
  Project,
  TaskBoardError,
  UpdateIssuePatch,
} from '../../task-board/task-board.interface';
export interface IssuePropertyPanelProps {
  readonly issue: Issue;
  readonly statuses: readonly IssueStatus[];
  readonly agents: readonly Agent[];
  readonly projects: readonly Project[];
  readonly availableLabels: readonly IssueLabel[];
  readonly tasks?: readonly IssueTask[];
  readonly selectedTaskId?: string;
  readonly worktree?: IssueWorktreeStatus;
  readonly worktreeRemoving?: boolean;
  readonly worktreeOpening?: boolean;
  readonly worktreeOpenError?: TaskBoardError;
  readonly onOpenWorktree?: () => void;
  readonly saving?: boolean;
  readonly layout?: 'inspector' | 'inline';
  readonly onUpdate: (patch: UpdateIssuePatch) => void;
  readonly onSetLabels: (labelIds: readonly string[]) => void;
  readonly onSelectTask?: (taskId: string) => void;
  readonly onRemoveWorktree?: () => void;
}
