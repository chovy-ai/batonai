import type { Turn } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import type { TaskBoardError } from '../task-board/task-board.interface';

const statusMessages = new Map<number, string>([
  [StatusCode.unavailable, 'Daemon is unavailable'],
  [StatusCode.issueNotFound, 'Issue not found'],
  [StatusCode.issueArchived, 'Issue is archived'],
  [StatusCode.issueConflict, 'Issue was updated elsewhere; refreshed latest state'],
  [StatusCode.invalidIssueTitle, 'Issue title is invalid'],
  [StatusCode.invalidIssueStatus, 'Issue status is invalid'],
  [StatusCode.invalidIssuePriority, 'Issue priority is invalid'],
  [StatusCode.issueParentCycle, 'Parent issue would create a cycle'],
  [StatusCode.issueAssigneeUnavailable, 'Selected agent assignee is unavailable'],
  [StatusCode.issueCommentNotFound, 'Comment not found'],
  [StatusCode.invalidIssueComment, 'Comment content is invalid'],
  [StatusCode.issueLabelNotFound, 'Label not found'],
  [StatusCode.issueLabelNameUsed, 'A label with this name already exists'],
  [StatusCode.issueTaskNotFound, 'Execution task not found'],
  [StatusCode.issueTaskNotAssigned, 'Assign an agent to run this issue'],
  [StatusCode.issueTaskBusy, 'Another task is already active for this issue'],
  [StatusCode.invalidIssueFile, 'Attached file or local path is invalid'],
  [StatusCode.issueSubIssueLimit, 'Sub-issue limit or nesting depth exceeded'],
  [StatusCode.issueTaskActive, 'Cannot remove worktree while a task is running'],
  [StatusCode.issueInvalidBatchSize, 'Select between 1 and 100 issues for batch update'],
  [StatusCode.issueInteractionNotPending, 'Interaction is already resolved'],
  [StatusCode.issueInvalidAnswer, 'Interaction answer is invalid'],
  [StatusCode.projectNotFound, 'Project not found'],
  [StatusCode.projectArchived, 'Project is archived'],
  [StatusCode.invalidProjectTitle, 'Project title is invalid'],
  [StatusCode.invalidProjectStatus, 'Project status is invalid'],
  [StatusCode.projectResourceNotFound, 'Project directory resource not found'],
  [StatusCode.projectResourcePathUsed, 'This directory is already bound to the project'],
  [StatusCode.invalidProjectResourcePath, 'Directory path is invalid or inaccessible'],
  [StatusCode.invalidProjectExecutionMode, 'Execution mode is invalid'],
  [
    StatusCode.projectWorktreeRequiresGit,
    'Worktree mode requires a Git repository with at least one commit',
  ],
  [StatusCode.invalidProjectPriority, 'Project priority is invalid'],
  [StatusCode.projectLeadUnavailable, 'Selected project lead is unavailable'],
  [StatusCode.worktreeNotGitRepo, 'Directory is no longer a valid Git repository'],
  [StatusCode.worktreeNoHeadCommit, 'Git repository has no HEAD commit for worktree isolation'],
  [StatusCode.worktreeGitFailed, 'Git worktree command failed'],
  [StatusCode.worktreePathOutsideRepo, 'Worktree path is outside the repository'],
  [StatusCode.agentContextExhausted, 'Agent context window exhausted'],
  [StatusCode.agentAuth, 'Agent provider authentication failed'],
  [StatusCode.agentRateLimit, 'Agent provider rate limit reached'],
  [StatusCode.agentTransport, 'Agent runtime connection failed'],
  [StatusCode.agentDaemonRestarted, 'Execution was interrupted because the daemon restarted'],
]);

export function describeTaskBoardError(error: unknown): TaskBoardError {
  if (error instanceof DaemonRequestError) {
    return {
      code: error.code,
      message: statusMessages.get(error.code) ?? error.message ?? 'Request failed',
      traceId: error.traceId,
    };
  }
  return { message: error instanceof Error ? error.message : String(error) };
}

export function taskTurnErrorMessage({ status, reason }: Turn): string | undefined {
  const code = reason?.code;
  if (status === 'interrupted' && code === StatusCode.agentDaemonRestarted) {
    return statusMessages.get(code);
  }
  if (status === 'failed') {
    return (
      (code === undefined ? undefined : statusMessages.get(code)) ?? reason?.msg ?? 'Run failed'
    );
  }
  return undefined;
}

export function taskToolErrorMessage(code: number): string {
  return statusMessages.get(code) ?? 'Tool call failed';
}
