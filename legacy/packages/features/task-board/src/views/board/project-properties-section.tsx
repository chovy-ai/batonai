import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, Select } from '@batonai/ui/components';
import { ChevronDown, ChevronRight } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import {
  type IssueAssigneeKind,
  ITaskBoardService,
  type Project,
  type ProjectStatus,
  type TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueAssigneeSelect } from '../shared/issue-assignee-select';
import { projectStatusBadgeVariant } from '../shared/issue-format';
import { IssuePrioritySelect } from '../shared/issue-priority-select';
import { PROJECT_STATUSES } from './project-status-options';
import { ProjectTargetField } from './project-target-field';

export const ProjectPropertiesSection = observer(function ProjectPropertiesSection({
  project,
}: {
  readonly project: Project;
}) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const [open, setOpen] = useState(true);
  const toggle = usePersistCallback(() => setOpen((value) => !value));
  const statusOptions = useMemo(
    () => PROJECT_STATUSES.map((entry) => ({ value: entry.value, label: t(entry.key) })),
    [t],
  );
  const status = usePersistCallback((value: string) => {
    void service.updateProject(project.projectId, { status: value as ProjectStatus });
  });
  const priority = usePersistCallback((value: TaskPriority) => {
    void service.updateProject(project.projectId, { priority: value });
  });
  const lead = usePersistCallback((leadKind?: IssueAssigneeKind, leadId?: string) => {
    void service.updateProject(
      project.projectId,
      leadKind && leadId ? { leadKind, leadId } : { clearLead: true },
    );
  });
  const currentStatus =
    PROJECT_STATUSES.find((entry) => entry.value === project.status) ??
    ({ key: 'projectStatusActive' } as const);
  return (
    <section className="mt-4.5 flex flex-col gap-1.5">
      <div className="flex h-4 self-start">
        <Button variant="subtle" size="task-row" onClick={toggle} aria-expanded={open}>
          <span className="-translate-y-(--baton-task-text-baseline-offset) text-task-property font-semibold">
            {t('propertiesHeading')}
          </span>
          {open ? (
            <ChevronDown size={12} aria-hidden="true" />
          ) : (
            <ChevronRight size={12} aria-hidden="true" />
          )}
        </Button>
      </div>
      {open && (
        <dl className="flex flex-col text-task-body [&>div]:h-7.5 [&_dt]:w-16.5 [&_dt]:shrink-0 [&_dt]:text-caption [&_dt]:text-muted-foreground [&_dd]:min-w-0 [&_dd]:flex-1">
          <div className="flex items-center gap-2.5">
            <dt>{t('statusLabel')}</dt>
            <dd>
              <Select
                value={project.status}
                onValueChange={status}
                options={statusOptions}
                appearance="inline"
                aria-label={t('statusLabel')}
                selectedLabel={
                  <Badge
                    variant={projectStatusBadgeVariant(project.status)}
                    size="xs"
                    className="h-5.75 gap-1.25 px-2 py-0 text-task-chip leading-4"
                  >
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                    {t(currentStatus.key)}
                  </Badge>
                }
              />
            </dd>
          </div>
          <div className="flex items-center gap-2.5">
            <dt>{t('priorityLabel')}</dt>
            <dd>
              <IssuePrioritySelect
                value={project.priority}
                onChange={priority}
                appearance="inline"
              />
            </dd>
          </div>
          <div className="flex items-center gap-2.5">
            <dt>{t('leadLabel')}</dt>
            <dd>
              <IssueAssigneeSelect
                agents={service.board.orderedAgents}
                assigneeKind={project.leadKind}
                assigneeId={project.leadId}
                onChange={lead}
                appearance="inline"
              />
            </dd>
          </div>
          <div className="flex items-center gap-2.5">
            <dt>{t('targetLabel')}</dt>
            <dd>
              <ProjectTargetField project={project} />
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
});
