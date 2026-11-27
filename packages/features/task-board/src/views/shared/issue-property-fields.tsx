import { useTranslator } from '@batonai/ui';
import { memo, type ReactNode } from 'react';
import type {
  Agent,
  Issue,
  IssueAssigneeKind,
  IssueLabel,
  IssueStatus,
  TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueAssigneeSelect } from './issue-assignee-select';
import { formatShortDate } from './issue-format';
import { IssueLabelsField } from './issue-labels-field';
import { IssuePrioritySelect } from './issue-priority-select';
import { IssueStatusSelect } from './issue-status-select';

export interface IssuePropertyFieldsProps {
  readonly issue: Issue;
  readonly statuses: readonly IssueStatus[];
  readonly agents: readonly Agent[];
  readonly availableLabels: readonly IssueLabel[];
  readonly saving: boolean;
  readonly projectControl: ReactNode;
  readonly onStatusChange: (status: string) => void;
  readonly onPriorityChange: (priority: TaskPriority) => void;
  readonly onAssigneeChange: (kind?: IssueAssigneeKind, id?: string) => void;
  readonly onSetLabels: (labelIds: readonly string[]) => void;
}

export const IssuePropertyFields = memo(function IssuePropertyFields({
  issue,
  statuses,
  agents,
  availableLabels,
  saving,
  projectControl,
  onStatusChange,
  onPriorityChange,
  onAssigneeChange,
  onSetLabels,
}: IssuePropertyFieldsProps) {
  const t = useTranslator(taskBoardMessages);
  const dueText = formatShortDate(issue.dueAt, true);

  return (
    <section className="flex flex-col gap-2.5 px-0.5">
      <h3 className="text-micro leading-3 font-semibold text-muted-foreground">
        {t('propertiesHeading')}
      </h3>
      <dl className="flex flex-col gap-2 text-micro [&>div]:min-h-5">
        <div className="flex items-center gap-2.5">
          <dt className="w-15 shrink-0 text-muted-foreground">{t('statusLabel')}</dt>
          <dd className="min-w-0 flex-1 translate-y-px">
            <IssueStatusSelect
              value={issue.status}
              statuses={statuses}
              onChange={onStatusChange}
              size="sm"
              appearance="inline"
              pillBadge
              disabled={saving}
            />
          </dd>
        </div>
        <div className="flex items-center gap-2.5">
          <dt className="w-15 shrink-0 text-muted-foreground">{t('priorityLabel')}</dt>
          <dd className="min-w-0 flex-1">
            <IssuePrioritySelect
              value={issue.priority}
              onChange={onPriorityChange}
              size="sm"
              appearance="inline"
              disabled={saving}
            />
          </dd>
        </div>
        <div className="flex items-center gap-2.5">
          <dt className="w-15 shrink-0 text-muted-foreground">{t('assigneeLabel')}</dt>
          <dd className="min-w-0 flex-1">
            <IssueAssigneeSelect
              assigneeKind={issue.assigneeKind}
              assigneeId={issue.assigneeId}
              agents={agents}
              onChange={onAssigneeChange}
              size="sm"
              appearance="inline"
              disabled={saving}
            />
          </dd>
        </div>
        <div className="flex items-center gap-2.5">
          <dt className="w-15 shrink-0 text-muted-foreground">{t('projectLabel')}</dt>
          <dd className="min-w-0 flex-1 translate-y-px">{projectControl}</dd>
        </div>
        <div className="flex items-center gap-2.5">
          <dt className="w-15 shrink-0 text-muted-foreground">{t('labelsLabel')}</dt>
          <dd className="min-w-0 flex-1">
            <IssueLabelsField
              labels={issue.labels}
              availableLabels={availableLabels}
              onSetLabels={onSetLabels}
            />
          </dd>
        </div>
        <div className="flex items-center gap-2.5">
          <dt className="w-15 shrink-0 text-muted-foreground">{t('dueLabel')}</dt>
          <dd className="min-w-0 flex-1 translate-y-px font-mono text-micro tabular-nums text-subtle-foreground">
            {dueText || '—'}
          </dd>
        </div>
      </dl>
    </section>
  );
});
