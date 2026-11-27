import { usePersistCallback } from '@batonai/ui';
import { Button, Separator } from '@batonai/ui/components';
import { memo } from 'react';
import type { Agent, Issue, IssueStatus } from '../../task-board/task-board.interface';
import { AgentProviderIcon } from '../shared/agent-provider-icon';
import { formatIssueIdentifier, formatSubIssueIdentifier } from '../shared/issue-format';
import { IssueStatusIcon } from '../shared/issue-status-icon';

export interface IssueSubIssueRowProps {
  readonly subIssue: Issue;
  readonly parentIssue?: Pick<Issue, 'number'>;
  readonly index: number;
  readonly status?: IssueStatus;
  readonly agent?: Agent;
  readonly doneKey: string;
  readonly todoKey: string;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onToggleStatus?: (issue: Issue, nextStatus: string) => void;
}

export const IssueSubIssueRow = memo(function IssueSubIssueRow({
  subIssue,
  parentIssue,
  index,
  status,
  agent,
  doneKey,
  todoKey,
  onOpenIssue,
  onToggleStatus,
}: IssueSubIssueRowProps) {
  const isDone = status?.category === 'done' || subIssue.status === 'done';
  const isInProgress = status?.category === 'started' || subIssue.status === 'in_progress';
  const identifier = parentIssue
    ? formatSubIssueIdentifier(parentIssue, index)
    : formatIssueIdentifier(subIssue);

  const handleToggle = usePersistCallback(() => {
    onToggleStatus?.(subIssue, isDone ? todoKey : doneKey);
  });

  const handleOpen = usePersistCallback(() => {
    onOpenIssue(subIssue.issueId);
  });

  return (
    <li className="relative flex h-6.5 items-center gap-1.25 px-3 transition-colors hover:bg-muted/50">
      {index > 0 && (
        <div className="absolute inset-x-2.5 top-0">
          <Separator tone="subtle" />
        </div>
      )}
      <Button
        size="inline-compact"
        variant="ghost"
        aria-label={status?.name ?? subIssue.status}
        onClick={handleToggle}
      >
        <IssueStatusIcon statusKey={subIssue.status} category={status?.category} size={12} />
      </Button>
      <span className="w-15 shrink-0 task-code-baseline font-mono text-task-code tabular-nums text-muted-foreground">
        {identifier}
      </span>
      <div className="grid min-w-0 flex-1">
        <Button size="inline-compact" variant="ghost" onClick={handleOpen}>
          <span
            className={
              isInProgress
                ? 'w-full min-w-0 task-text-baseline truncate text-left text-task-body font-medium text-foreground'
                : `w-full min-w-0 task-text-baseline truncate text-left text-task-body font-normal ${isDone ? 'text-muted-foreground' : 'text-subtle-foreground'}`
            }
          >
            {subIssue.title}
          </span>
        </Button>
      </div>
      {(subIssue.activeTaskId || (isInProgress && agent)) && (
        <span className="shrink-0">
          <AgentProviderIcon provider={agent?.provider} size={13} />
        </span>
      )}
    </li>
  );
});
