import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AttentionDot, Avatar, Badge, KanbanTaskCard, ProgressRing } from '@batonai/ui/components';
import { KanbanPriorityIcon } from '@batonai/ui/icons';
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
  projectBadgeToneClass,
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
      className="h-4.5 border-0 gap-1 font-mono text-task-badge tabular-nums"
    >
      <AttentionDot tone="accent" />
      <span>{runningElapsed || t('executionRunning')}</span>
    </Badge>
  ) : isUnread ? (
    <AttentionDot tone="accent" />
  ) : undefined;

  const projectBadge =
    showProjectPill && project ? (
      <Badge
        size="xs"
        className={`h-4.5 border-0 text-task-timer ${projectBadgeToneClass(projectColorKey(project))}`}
      >
        {projectShortName(project.title)}
      </Badge>
    ) : null;

  const labelBadges = issue.labels.slice(0, 3).map((label) => (
    <Badge
      key={label.labelId}
      variant="secondary"
      size="xs"
      className="h-4.5 gap-1.25 border-0 ring-shadow text-task-timer text-subtle-foreground"
    >
      <span
        aria-hidden="true"
        className="rounded-full size-1.5 shrink-0"
        style={label.color ? { backgroundColor: label.color } : undefined}
      />
      <span>{label.name}</span>
    </Badge>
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
      <span className="inline-flex min-w-0 items-center gap-1.5 text-subtle-foreground">
        <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-muted">
          <AgentProviderIcon provider={agent?.provider} size={10} />
        </span>
        <span className="truncate">{agent?.name ?? issue.assigneeId}</span>
      </span>
    ) : issue.assigneeKind === 'user' ? (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-subtle-foreground">
        <Avatar
          name={userName}
          fallback={userName.slice(0, 1)}
          size="2xs"
          tone="accent"
          decorative
        />
        <span className="truncate">{userName}</span>
      </span>
    ) : (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <span
          aria-hidden="true"
          className="size-4 shrink-0 rounded-full border border-dashed border-control"
        />
        <span className="truncate">{t('unassigned')}</span>
      </span>
    );

  const dueText = formatShortDate(issue.dueAt);
  const metadata =
    progress && progress.total > 0 ? (
      <ProgressRing
        completed={progress.completed}
        total={progress.total}
        size={12}
        strokeWidth={1.5}
        density="compact"
        showText
      />
    ) : dueText ? (
      <span className="text-task-timer leading-4 tabular-nums text-muted-foreground">
        {dueText}
      </span>
    ) : undefined;

  return (
    <KanbanTaskCard
      itemId={issue.issueId}
      columnId={columnId}
      identifier={formatIssueIdentifier(issue)}
      title={issue.title}
      priority={<KanbanPriorityIcon size={12} priority={toKanbanPriority(issue.priority)} />}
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
