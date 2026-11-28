import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AttentionDot,
  Avatar,
  Badge,
  KanbanTaskCard,
  ProgressRing,
  TaskPill,
} from '@batonai/ui/components';
import { KanbanPriorityIcon, TaskUnassigned } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type {
  Agent,
  Issue,
  Project,
  TaskBoardOpenMode,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from '../shared/agent-provider-icon';
import {
  formatElapsedDuration,
  formatIssueIdentifier,
  formatShortDate,
  formatUserDisplayName,
  projectColorKey,
  projectShortName,
  toKanbanPriority,
} from '../shared/issue-format';

export interface BoardKanbanCardProps {
  readonly issue: Issue;
  readonly columnId: string;
  readonly project?: Project;
  readonly showProjectPill?: boolean;
  readonly agent?: Agent;
  readonly progress?: { readonly completed: number; readonly total: number };
  readonly isUnread: boolean;
  readonly openMode: TaskBoardOpenMode;
  readonly selected: boolean;
  readonly selectionMode: boolean;
  readonly active: boolean;
  readonly onToggleSelection: (issueId: string) => void;
  readonly onPeekIssue: (issueId: string) => void;
  readonly onOpenIssue: (issueId: string) => void;
}

export const BoardKanbanCard = observer(function BoardKanbanCard({
  issue,
  columnId,
  project,
  showProjectPill = false,
  agent,
  progress,
  isUnread,
  openMode,
  selected,
  selectionMode,
  active,
  onToggleSelection,
  onPeekIssue,
  onOpenIssue,
}: BoardKanbanCardProps) {
  const t = useTranslator(taskBoardMessages);
  const isRunning = Boolean(issue.activeTaskId);
  const runningElapsed = isRunning ? formatElapsedDuration(issue.lastActivityAt) : '';

  const handleSelectedChange = usePersistCallback(() => {
    onToggleSelection(issue.issueId);
  });
  const handlePreview = usePersistCallback(() => {
    onPeekIssue(issue.issueId);
  });
  const handleOpen = usePersistCallback(() => {
    onOpenIssue(issue.issueId);
  });

  const activity = isRunning ? (
    <Badge
      variant="info"
      size="xs"
      className="h-5 border-0 gap-1 font-mono text-task-badge tabular-nums"
    >
      <AttentionDot tone="accent" />
      <span>{runningElapsed || t('executionRunning')}</span>
    </Badge>
  ) : isUnread ? (
    <AttentionDot tone="accent" />
  ) : undefined;

  const projectBadge =
    showProjectPill && project ? (
      <TaskPill
        size="card"
        projectColorKey={projectColorKey(project)}
        label={projectShortName(project.title)}
      />
    ) : null;

  const labelBadges = issue.labels
    .slice(0, 3)
    .map((label) => (
      <TaskPill
        key={label.labelId}
        size="card"
        label={label.name}
        dotColor={label.color}
        outlined
      />
    ));

  const tags =
    projectBadge || labelBadges.length > 0 ? (
      <>
        {projectBadge}
        {labelBadges}
      </>
    ) : undefined;

  const userName = formatUserDisplayName(issue.assigneeId, t('userAuthor'));
  const assignee =
    issue.assigneeKind === 'agent' && issue.assigneeId ? (
      <span className="inline-flex min-w-0 items-center gap-1.75 text-subtle-foreground">
        <span className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-muted">
          <AgentProviderIcon provider={agent?.provider} size={12} />
        </span>
        <span className="truncate">{agent?.name ?? issue.assigneeId}</span>
      </span>
    ) : issue.assigneeKind === 'user' ? (
      <span className="inline-flex min-w-0 items-center gap-1.75 text-subtle-foreground">
        <Avatar
          name={userName}
          fallback={userName.slice(0, 1)}
          size="micro"
          tone="accent"
          decorative
        />
        <span className="truncate">{userName}</span>
      </span>
    ) : (
      <span className="inline-flex min-w-0 items-center gap-1.75 text-muted-foreground">
        <TaskUnassigned aria-hidden="true" strokeOpacity={0.4} className="text-muted-foreground" />
        <span className="truncate">{t('unassigned')}</span>
      </span>
    );

  const dueText = formatShortDate(issue.dueAt);
  const progressNode =
    progress && progress.total > 0 ? (
      <ProgressRing
        completed={progress.completed}
        total={progress.total}
        size={14}
        strokeWidth={1.5}
        density="compact"
        showText
      />
    ) : undefined;
  const metadata =
    dueText || progressNode ? (
      <>
        {dueText && (
          <span className="text-task-chip leading-4 text-muted-foreground">{dueText}</span>
        )}
        {progressNode}
      </>
    ) : undefined;

  return (
    <KanbanTaskCard
      itemId={issue.issueId}
      columnId={columnId}
      identifier={formatIssueIdentifier(issue)}
      title={issue.title}
      priority={<KanbanPriorityIcon size={14} priority={toKanbanPriority(issue.priority)} />}
      activity={activity}
      tags={tags}
      assignee={assignee}
      metadata={metadata}
      openMode={openMode}
      selected={selected}
      selectionMode={selectionMode}
      active={active}
      onSelectedChange={handleSelectedChange}
      onPreview={handlePreview}
      onOpen={handleOpen}
    />
  );
});
