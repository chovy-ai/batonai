import { useTranslator } from '@batonai/ui';
import { ProjectIcon, Select } from '@batonai/ui/components';
import { Folder } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type {
  Agent,
  IssueAssigneeKind,
  IssueStatus,
  Project,
  TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueAssigneeSelect } from './issue-assignee-select';
import { projectColorKey, projectMonogram } from './issue-format';
import { IssuePrioritySelect } from './issue-priority-select';
import { IssueStatusSelect } from './issue-status-select';

export const NO_PROJECT_VALUE = '__no_project__';

export interface CreateIssueMetaFieldsProps {
  readonly status: string;
  readonly statuses: readonly IssueStatus[];
  readonly onStatusChange: (status: string) => void;
  readonly priority: TaskPriority;
  readonly onPriorityChange: (priority: TaskPriority) => void;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly agents: readonly Agent[];
  readonly onAssigneeChange: (kind?: IssueAssigneeKind, id?: string) => void;
  readonly projectId: string;
  readonly projects: readonly Project[];
  readonly onProjectChange: (projectId: string) => void;
}

export const CreateIssueMetaFields = memo(function CreateIssueMetaFields({
  status,
  statuses,
  onStatusChange,
  priority,
  onPriorityChange,
  assigneeKind,
  assigneeId,
  agents,
  onAssigneeChange,
  projectId,
  projects,
  onProjectChange,
}: CreateIssueMetaFieldsProps) {
  const t = useTranslator(taskBoardMessages);
  const currentProject = projects.find((project) => project.projectId === projectId);

  const projectOptions = useMemo(
    () => [
      { value: NO_PROJECT_VALUE, label: t('noProject') },
      ...projects.map((project) => ({
        value: project.projectId,
        label: project.title,
      })),
    ],
    [projects, t],
  );

  const selectedProjectLabel = currentProject ? (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <ProjectIcon
        monogram={currentProject.icon || projectMonogram(currentProject.title)}
        colorKey={projectColorKey(currentProject)}
        size="compact"
      />
      <span className="max-w-36 truncate">{currentProject.title}</span>
    </span>
  ) : (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
      <Folder size={14} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{t('noProject')}</span>
    </span>
  );

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-5 py-2.5">
      <IssueStatusSelect
        value={status}
        statuses={statuses}
        onChange={onStatusChange}
        size="sm"
        appearance="pill"
      />
      <IssuePrioritySelect
        value={priority}
        onChange={onPriorityChange}
        size="sm"
        appearance="pill"
      />
      <IssueAssigneeSelect
        assigneeKind={assigneeKind}
        assigneeId={assigneeId}
        agents={agents}
        onChange={onAssigneeChange}
        size="sm"
        appearance="pill"
      />
      <Select
        value={projectId}
        onValueChange={onProjectChange}
        options={projectOptions}
        size="sm"
        appearance="pill"
        aria-label={t('projectLabel')}
        selectedLabel={selectedProjectLabel}
      />
    </div>
  );
});
