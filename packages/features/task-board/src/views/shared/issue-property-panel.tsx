import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Select, Separator } from '@batonai/ui/components';
import { memo, useMemo } from 'react';
import type {
  IssueAssigneeKind,
  IssueTask,
  TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueAssigneeSelect } from './issue-assignee-select';
import { IssueExecutionRunsList } from './issue-execution-runs-list';
import { projectBadgeToneClass, projectColorKey } from './issue-format';
import { IssuePrioritySelect } from './issue-priority-select';
import { IssuePropertyFields } from './issue-property-fields';
import type { IssuePropertyPanelProps } from './issue-property-panel-props';
import { IssueStatusSelect } from './issue-status-select';
import { IssueWorktreeSection } from './issue-worktree-section';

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
  worktreeOpening = false,
  worktreeOpenError,
  onOpenWorktree,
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
    <Badge
      size="xs"
      className={`${projectBadgeToneClass(projectColorKey(currentProject))} border-0 pl-2 pr-2.5 py-0 leading-3.5 ${layout === 'inline' ? 'h-5.25 text-task-meta' : 'h-5'}`}
    >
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
          pillBadge="comfortable"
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
    <div className="flex flex-col px-3.5 py-4">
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
      {hasWorktree && (
        <div className="pt-4 pb-2.5">
          <Separator tone="subtle" />
        </div>
      )}
      <IssueWorktreeSection
        branchName={branchName}
        worktreePath={worktreePath}
        worktree={worktree}
        removing={worktreeRemoving}
        opening={worktreeOpening}
        openError={worktreeOpenError}
        onOpen={onOpenWorktree}
        variant="card"
        onRemove={onRemoveWorktree}
      />
      {tasks.length > 0 && (
        <div className="pt-5 pb-2.5">
          <Separator tone="subtle" />
        </div>
      )}
      <IssueExecutionRunsList
        tasks={tasks}
        agents={agents}
        selectedTaskId={selectedTaskId}
        onSelectTask={onSelectTask}
      />
    </div>
  );
});
