import { useTranslator } from '@batonai/ui';
import { Field, Select } from '@batonai/ui/components';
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

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label={t('statusLabel')}>
        {(control) => (
          <IssueStatusSelect
            id={control.id}
            value={status}
            statuses={statuses}
            onChange={onStatusChange}
            size="sm"
          />
        )}
      </Field>
      <Field label={t('priorityLabel')}>
        {(control) => (
          <IssuePrioritySelect
            id={control.id}
            value={priority}
            onChange={onPriorityChange}
            size="sm"
          />
        )}
      </Field>
      <Field label={t('assigneeLabel')}>
        {(control) => (
          <IssueAssigneeSelect
            id={control.id}
            assigneeKind={assigneeKind}
            assigneeId={assigneeId}
            agents={agents}
            onChange={onAssigneeChange}
            size="sm"
          />
        )}
      </Field>
      <Field label={t('projectLabel')}>
        {(control) => (
          <Select
            id={control.id}
            value={projectId}
            onValueChange={onProjectChange}
            options={projectOptions}
            size="sm"
            aria-label={t('projectLabel')}
          />
        )}
      </Field>
    </div>
  );
});
