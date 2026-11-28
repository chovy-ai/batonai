import { usePersistCallback } from '@batonai/ui';
import { SidebarTreeItem } from '@batonai/ui/components';
import { memo } from 'react';
import type { Agent, Issue, IssueStatus } from '../../task-board/task-board.interface';
import { AgentProviderIcon } from './agent-provider-icon';
import { IssueStatusIcon } from './issue-status-icon';

export const ProjectTreeIssueRow = memo(function ProjectTreeIssueRow({
  issue,
  agent,
  category,
  active,
  onOpenIssue,
}: {
  readonly issue: Issue;
  readonly agent?: Agent;
  readonly category?: IssueStatus['category'];
  readonly active: boolean;
  readonly onOpenIssue: (issueId: string) => void;
}) {
  const handleOpen = usePersistCallback(() => {
    onOpenIssue(issue.issueId);
  });

  return (
    <SidebarTreeItem
      label={issue.title}
      size="task-child"
      active={active}
      icon={<IssueStatusIcon statusKey={issue.status} category={category} size={14} />}
      trailing={
        issue.activeTaskId && agent ? (
          <AgentProviderIcon provider={agent.provider} size={14} />
        ) : undefined
      }
      onClick={handleOpen}
    />
  );
});
