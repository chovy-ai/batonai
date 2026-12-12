import { usePersistCallback } from '@batonai/ui';
import { Button, PriorityCheckbox, Separator } from '@batonai/ui/components';
import { KanbanPriorityIcon } from '@batonai/ui/icons';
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
    <li
      id={`subissue-${subIssue.issueId}`}
      className="group/subissue relative grid h-8.5 task-subissue-columns items-center gap-2 px-3 hover:bg-hover"
    >
      {index > 0 && (
        <div className="absolute inset-x-3 top-0">
          <Separator tone="subtle" />
        </div>
      )}
      <span className="translate-x-px">
        <PriorityCheckbox
          priority={<KanbanPriorityIcon priority={subIssue.priority} size={14} />}
          checked={isDone}
          label={identifier}
          onCheckedChange={onToggleStatus ? handleToggle : undefined}
        />
      </span>
      <IssueStatusIcon statusKey={subIssue.status} category={status?.category} size={14} />
      <span className="w-17 shrink-0 font-mono text-task-code tabular-nums text-muted-foreground">
        {identifier}
      </span>
      <div className="grid min-w-0 flex-1">
        <Button size="task-row" variant="plain" onClick={handleOpen}>
          <span
            className={
              isInProgress
                ? 'w-full min-w-0 truncate text-left text-label font-medium text-foreground'
                : `w-full min-w-0 truncate text-left text-label font-normal ${isDone ? 'text-muted-foreground' : 'text-subtle-foreground'}`
            }
          >
            {subIssue.title}
          </span>
        </Button>
      </div>
      {(subIssue.activeTaskId || (isInProgress && agent)) && (
        <span className="shrink-0">
          <AgentProviderIcon provider={agent?.provider} size={14} />
        </span>
      )}
    </li>
  );
});
