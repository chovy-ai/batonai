import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, ProjectIcon, PullRequestPanel, Select, TaskPill } from '@batonai/ui/components';
import { memo, useMemo } from 'react';
import type { IssueAssigneeKind, TaskPriority } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueAssigneeSelect } from './issue-assignee-select';
import { IssueExecutionRunsList } from './issue-execution-runs-list';
import { projectColorKey, projectMonogram } from './issue-format';
import { IssueLabelsField } from './issue-labels-field';
import { IssuePrioritySelect } from './issue-priority-select';
import { IssuePropertyFields } from './issue-property-fields';
import type { IssuePropertyPanelProps } from './issue-property-panel-props';
import { IssueStatusSelect } from './issue-status-select';
import { IssueWorktreeSection } from './issue-worktree-section';

const NO_PROJECT = '__no_project__';
const EMPTY_REQUESTS: readonly never[] = [];

export const IssuePropertyPanel = memo(function IssuePropertyPanel({
  issue,
  statuses,
  agents,
  projects,
  availableLabels,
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
    <TaskPill
      size={layout === 'inline' ? 'project' : 'project-inspector'}
      label={currentProject.title}
      outlined={layout === 'inline'}
      projectColorKey={layout === 'inline' ? undefined : projectColorKey(currentProject)}
      icon={
        <ProjectIcon
          size="xs"
          monogram={currentProject.icon || projectMonogram(currentProject.title)}
          colorKey={projectColorKey(currentProject)}
        />
      }
    />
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
        <div className="basis-full">
          <IssueLabelsField
            removable={false}
            labels={issue.labels}
            availableLabels={availableLabels}
            onSetLabels={onSetLabels}
          />
        </div>
      </div>
    );
  }

  const branchName = worktree?.branchName || issue.branchName;
  const worktreePath = worktree?.worktreePath || issue.worktreePath;

  return (
    <div className="flex flex-col px-4.5 pt-4.5 pb-4">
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
        onUpdate={onUpdate}
      />
      <div className="mt-1.75 flex flex-col gap-5">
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
        <PullRequestPanel
          title={t('pullRequests')}
          emptyLabel={t('pullRequestsUnavailable')}
          items={EMPTY_REQUESTS}
        />
        <IssueExecutionRunsList
          issueId={issue.issueId}
          selectedTaskId={selectedTaskId}
          onSelectTask={onSelectTask}
        />
      </div>
    </div>
  );
});
