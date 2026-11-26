import {
  AttentionDot,
  Badge,
  type CollectionColumn,
  ProgressRing,
  RelativeTime,
  RunStatusIcon,
} from '@batonai/ui/components';
import { KanbanPriorityIcon, User } from '@batonai/ui/icons';
import type {
  Agent,
  ChildIssueProgress,
  Issue,
  IssueStatus,
} from '../../task-board/task-board.interface';
import { AgentProviderIcon } from '../shared/agent-provider-icon';
import { formatIssueIdentifier, toKanbanPriority } from '../shared/issue-format';
import { IssueStatusIcon } from '../shared/issue-status-icon';

export interface BoardListColumnLabels {
  readonly title: string;
  readonly status: string;
  readonly priority: string;
  readonly assignee: string;
  readonly subIssues: string;
  readonly updatedAt: string;
  readonly userAuthor: string;
}

export interface BoardListColumnData {
  readonly statusByKey: ReadonlyMap<string, IssueStatus>;
  readonly agents: ReadonlyMap<string, Agent>;
  readonly unreadIssueIds: ReadonlySet<string>;
  readonly childProgressByIssueId: ReadonlyMap<string, ChildIssueProgress>;
}

export function buildBoardListColumns(
  data: BoardListColumnData,
  labels: BoardListColumnLabels,
): CollectionColumn<Issue>[] {
  const { statusByKey, agents, unreadIssueIds, childProgressByIssueId } = data;
  return [
    {
      id: 'title',
      label: labels.title,
      width: 'grow',
      render: (issue) => (
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-micro text-muted-foreground">
            {formatIssueIdentifier(issue)}
          </span>
          <span className="min-w-0 truncate font-medium text-foreground">{issue.title}</span>
          {Boolean(issue.activeTaskId) && <RunStatusIcon status="running" />}
          {unreadIssueIds.has(issue.issueId) && <AttentionDot />}
          {issue.labels.slice(0, 2).map((label) => (
            <Badge key={label.labelId} variant="secondary">
              {label.name}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      id: 'status',
      label: labels.status,
      render: (issue) => {
        const status = statusByKey.get(issue.status);
        return (
          <span className="inline-flex items-center gap-1.5 text-caption text-foreground">
            <IssueStatusIcon statusKey={issue.status} category={status?.category} size={13} />
            <span>{status?.name ?? issue.status}</span>
          </span>
        );
      },
    },
    {
      id: 'priority',
      label: labels.priority,
      render: (issue) => <KanbanPriorityIcon priority={toKanbanPriority(issue.priority)} />,
    },
    {
      id: 'assignee',
      label: labels.assignee,
      render: (issue) => {
        if (issue.assigneeKind === 'agent' && issue.assigneeId) {
          const agent = agents.get(issue.assigneeId);
          return (
            <span className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
              <AgentProviderIcon provider={agent?.provider} size={13} />
              <span className="truncate">{agent?.name ?? issue.assigneeId}</span>
            </span>
          );
        }
        if (issue.assigneeKind === 'user') {
          return (
            <span className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
              <User size={13} aria-hidden="true" />
              <span>{labels.userAuthor}</span>
            </span>
          );
        }
        return <span className="text-caption text-muted-foreground">—</span>;
      },
    },
    {
      id: 'subIssues',
      label: labels.subIssues,
      priority: 'secondary',
      render: (issue) => {
        const progress = childProgressByIssueId.get(issue.issueId);
        if (!progress || progress.total === 0) {
          return <span className="text-caption text-muted-foreground">—</span>;
        }
        return <ProgressRing completed={progress.completed} total={progress.total} showText />;
      },
    },
    {
      id: 'updatedAt',
      label: labels.updatedAt,
      priority: 'secondary',
      render: (issue) => <RelativeTime value={issue.updatedAt} />,
    },
  ];
}
