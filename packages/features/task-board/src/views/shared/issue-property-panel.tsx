import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Select, Separator } from '@batonai/ui/components';
import { memo, useMemo } from 'react';
import type {
  Agent,
  Issue,
  IssueAssigneeKind,
  IssueLabel,
  IssueStatus,
  IssueTask,
  IssueWorktreeStatus,
  Project,
  TaskPriority,
  UpdateIssuePatch,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueAssigneeSelect } from './issue-assignee-select';
import { IssueExecutionRunsList } from './issue-execution-runs-list';
import { projectBadgeToneClass, projectColorKey } from './issue-format';
import { IssuePrioritySelect } from './issue-priority-select';
import { IssuePropertyFields } from './issue-property-fields';
import { IssueStatusSelect } from './issue-status-select';
import { IssueWorktreeSection } from './issue-worktree-section';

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
  readonly saving?: boolean;
  readonly layout?: 'inspector' | 'inline';
  readonly onUpdate: (patch: UpdateIssuePatch) => void;
  readonly onSetLabels: (labelIds: readonly string[]) => void;
  readonly onSelectTask?: (taskId: string) => void;
  readonly onRemoveWorktree?: () => void;
}

const NO_PROJECT = '__no_project__';
const EMPTY_TASKS: readonly IssueTask[] = [];

export const IssuePropertyPanel = memo(function IssuePropertyPanel({
  issue,
  statuses,
  agents,
  projects,
  availableLabels,
  tasks = EMPTY_TASKS,
  selectedTaskId,
  worktree,
  worktreeRemoving = false,
  saving = false,
  layout = 'inspector',
  onUpdate,
  onSetLabels,
  onSelectTask,
  onRemoveWorktree,
}: IssuePropertyPanelProps) {
  const t = useTranslator(taskBoardMessages);

  const handleStatusChange = usePersistCallback((status: string) => {
    if (status !== issue.status) {
      onUpdate({ status });
    }
  });
  const handlePriorityChange = usePersistCallback((priority: TaskPriority) => {
    if (priority !== issue.priority) {
      onUpdate({ priority });
    }
  });
  const handleAssigneeChange = usePersistCallback(
    (assigneeKind?: IssueAssigneeKind, assigneeId?: string) =>
      onUpdate(assigneeKind && assigneeId ? { assigneeKind, assigneeId } : { clearAssignee: true }),
  );
  const handleProjectChange = usePersistCallback((next: string) => {
    if (next === NO_PROJECT && issue.projectId) {
      onUpdate({ clearProject: true });
    } else if (next !== NO_PROJECT && next !== issue.projectId) {
      onUpdate({ projectId: next });
    }
  });

  const currentProject = projects.find((project) => project.projectId === issue.projectId);
  const projectOptions = useMemo(
    () => [
      { value: NO_PROJECT, label: t('noProject') },
      ...projects.map((project) => ({ value: project.projectId, label: project.title })),
    ],
    [projects, t],
  );

  const projectSelectedLabel = currentProject ? (
    <Badge size="xs" className={projectBadgeToneClass(projectColorKey(currentProject))}>
      {currentProject.title}
    </Badge>
  ) : (
    <Badge variant="secondary" size="xs">
      {t('noProject')}
    </Badge>
  );

  const projectControl = (
    <Select
      value={issue.projectId ?? NO_PROJECT}
      onValueChange={handleProjectChange}
      options={projectOptions}
      size="sm"
      appearance="inline"
      disabled={saving}
      aria-label={t('projectLabel')}
      selectedLabel={projectSelectedLabel}
    />
  );

  if (layout === 'inline') {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <IssueStatusSelect
          value={issue.status}
          statuses={statuses}
          onChange={handleStatusChange}
          size="sm"
          appearance="inline"
          pillBadge
          disabled={saving}
        />
        <IssuePrioritySelect
          value={issue.priority}
          onChange={handlePriorityChange}
          size="sm"
          appearance="inline"
          pillBadge
          disabled={saving}
        />
        <IssueAssigneeSelect
          assigneeKind={issue.assigneeKind}
          assigneeId={issue.assigneeId}
          agents={agents}
          onChange={handleAssigneeChange}
          size="sm"
          appearance="inline"
          pillBadge
          disabled={saving}
        />
        {projectControl}
      </div>
    );
  }

  const branchName = worktree?.branchName || issue.branchName;
  const worktreePath = worktree?.worktreePath || issue.worktreePath;
  const hasWorktree = Boolean(worktree?.exists || worktreePath || branchName);

  return (
    <div className="flex flex-col gap-3.5 p-4">
      <IssuePropertyFields
        issue={issue}
        statuses={statuses}
        agents={agents}
        availableLabels={availableLabels}
        saving={saving}
        projectControl={projectControl}
        onStatusChange={handleStatusChange}
        onPriorityChange={handlePriorityChange}
        onAssigneeChange={handleAssigneeChange}
        onSetLabels={onSetLabels}
      />
      {hasWorktree && <Separator />}
      <IssueWorktreeSection
        branchName={branchName}
        worktreePath={worktreePath}
        worktree={worktree}
        removing={worktreeRemoving}
        variant="card"
        onRemove={onRemoveWorktree}
      />
      {tasks.length > 0 && <Separator />}
      <IssueExecutionRunsList
        tasks={tasks}
        agents={agents}
        selectedTaskId={selectedTaskId}
        onSelectTask={onSelectTask}
      />
    </div>
  );
});
