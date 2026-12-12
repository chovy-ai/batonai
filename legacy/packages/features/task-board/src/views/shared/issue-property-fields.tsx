import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DatePicker } from '@batonai/ui/components';
import { ChevronDown, ChevronRight } from '@batonai/ui/icons';
import { memo, type ReactNode, useState } from 'react';
import type {
  Agent,
  Issue,
  IssueAssigneeKind,
  IssueLabel,
  IssueStatus,
  TaskPriority,
  UpdateIssuePatch,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueAssigneeSelect } from './issue-assignee-select';
import { IssueDateProperties } from './issue-date-properties';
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
  readonly onUpdate: (patch: UpdateIssuePatch) => void;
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
  onUpdate,
}: IssuePropertyFieldsProps) {
  const t = useTranslator(taskBoardMessages);
  const [open, setOpen] = useState(true);
  const toggle = usePersistCallback(() => setOpen((value) => !value));
  const dueDate = issue.dueAt ? new Date(issue.dueAt) : undefined;
  const updateDate = usePersistCallback((date: Date | undefined) =>
    onUpdate(date ? { dueAt: date.toISOString() } : { clearDueAt: true }),
  );
  const updateStart = usePersistCallback((date: Date | undefined) =>
    onUpdate(date ? { startAt: date.toISOString() } : { clearStartAt: true }),
  );

  return (
    <section className="flex flex-col gap-1 px-0.5">
      <div className="h-5 -translate-x-0.5 -translate-y-0.5 self-start">
        <Button size="inline" variant="subtle" aria-expanded={open} onClick={toggle}>
          <span className="min-w-16.25 -translate-y-px text-left text-task-property font-semibold">
            {t('propertiesHeading')}
          </span>
          {open ? (
            <ChevronDown
              size={12}
              strokeWidth={1.85}
              aria-hidden="true"
              className="text-faint-foreground"
            />
          ) : (
            <ChevronRight
              size={12}
              strokeWidth={1.85}
              aria-hidden="true"
              className="text-faint-foreground"
            />
          )}
        </Button>
      </div>
      {open && (
        <>
          <dl className="flex flex-col text-task-property [&>div]:h-7.5">
            <div className="flex items-center gap-2.5">
              <dt className="w-17 shrink-0 text-muted-foreground">{t('statusLabel')}</dt>
              <dd className="min-w-0 flex-1">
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
              <dt className="w-17 shrink-0 text-muted-foreground">{t('priorityLabel')}</dt>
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
              <dt className="w-17 shrink-0 text-muted-foreground">{t('assigneeLabel')}</dt>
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
              <dt className="w-17 shrink-0 text-muted-foreground">{t('projectLabel')}</dt>
              <dd className="min-w-0 flex-1">{projectControl}</dd>
            </div>
            <div className="flex items-center gap-2.5">
              <dt className="w-17 shrink-0 text-muted-foreground">{t('labelsLabel')}</dt>
              <dd className="min-w-0 flex-1">
                <IssueLabelsField
                  labels={issue.labels}
                  availableLabels={availableLabels}
                  onSetLabels={onSetLabels}
                />
              </dd>
            </div>
            <div className="flex items-center gap-2.5">
              <dt className="w-17 shrink-0 text-muted-foreground">{t('dueLabel')}</dt>
              <dd className="min-w-0 flex-1">
                <DatePicker
                  id={`due-${issue.issueId}`}
                  label={t('dueLabel')}
                  value={dueDate}
                  onValueChange={updateDate}
                  size="sm"
                  appearance="inline"
                  clearable
                  disabled={saving}
                  placeholder="—"
                />
              </dd>
            </div>
            {issue.startAt && (
              <div className="flex items-center gap-2.5">
                <dt className="w-17 shrink-0 text-muted-foreground">{t('startLabel')}</dt>
                <dd className="min-w-0 flex-1">
                  <DatePicker
                    label={t('startLabel')}
                    value={new Date(issue.startAt)}
                    onValueChange={updateStart}
                    size="sm"
                    appearance="inline"
                    clearable
                    disabled={saving}
                  />
                </dd>
              </div>
            )}
          </dl>
          <div className="h-6 self-start">
            <IssueDateProperties
              startAt={issue.startAt}
              dueAt={issue.dueAt}
              disabled={saving}
              onUpdate={onUpdate}
            />
          </div>
        </>
      )}
    </section>
  );
});
