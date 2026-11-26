import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, Progress, ProjectIcon, Select, Separator } from '@batonai/ui/components';
import { X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  ITaskBoardService,
  type Project,
  type ProjectStatus,
  type TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import {
  formatDateRange,
  formatUserDisplayName,
  projectColorKey,
  projectMonogram,
  projectStatusBadgeVariant,
} from '../shared/issue-format';
import { IssuePrioritySelect } from '../shared/issue-priority-select';
import { ProjectDirectoriesSection } from './project-directories-section';

export interface ProjectSettingsInspectorProps {
  readonly project: Project;
  readonly onClose: () => void;
}

const PROJECT_STATUSES: readonly {
  readonly value: ProjectStatus;
  readonly key:
    | 'projectStatusActive'
    | 'projectStatusPlanned'
    | 'projectStatusPaused'
    | 'projectStatusCompleted'
    | 'projectStatusBacklog'
    | 'projectStatusCancelled';
}[] = [
  { value: 'active', key: 'projectStatusActive' },
  { value: 'planned', key: 'projectStatusPlanned' },
  { value: 'paused', key: 'projectStatusPaused' },
  { value: 'completed', key: 'projectStatusCompleted' },
  { value: 'backlog', key: 'projectStatusBacklog' },
  { value: 'cancelled', key: 'projectStatusCancelled' },
];

export const ProjectSettingsInspector = observer(function ProjectSettingsInspector({
  project,
  onClose,
}: ProjectSettingsInspectorProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const stats = service.projects.stats.get(project.projectId);

  const doneCount = stats?.done ?? 0;
  const totalCount = stats?.total ?? 0;
  const activeCount = stats?.activeTasks ?? 0;
  const progressValue = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const statusOptions = useMemo(
    () => PROJECT_STATUSES.map((entry) => ({ value: entry.value, label: t(entry.key) })),
    [t],
  );
  const currentStatusEntry =
    PROJECT_STATUSES.find((entry) => entry.value === project.status) ??
    ({ value: 'active', key: 'projectStatusActive' } as const);

  const handleStatusChange = usePersistCallback((next: string) => {
    if (next !== project.status) {
      void service.updateProject(project.projectId, { status: next as ProjectStatus });
    }
  });

  const handlePriorityChange = usePersistCallback((priority: TaskPriority) => {
    if (priority !== project.priority) {
      void service.updateProject(project.projectId, { priority });
    }
  });

  const leadAgent =
    project.leadKind === 'agent' && project.leadId
      ? service.board.agents.get(project.leadId)
      : undefined;
  const leadName = leadAgent
    ? leadAgent.name
    : project.leadKind === 'user' || project.leadId
      ? formatUserDisplayName(project.leadId, t('userAuthor'))
      : '—';
  const targetRange = formatDateRange(project.startAt, project.dueAt);

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-divider px-4">
        <h2 className="truncate text-caption font-semibold text-foreground/85">
          {t('projectSettingsTitle')}
        </h2>
        <Button size="icon-xs" variant="ghost" aria-label={t('closePanel')} onClick={onClose}>
          <X size={14} aria-hidden="true" />
        </Button>
      </header>

      <div className="baton-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-4 pt-2.5 pb-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2.5">
            <ProjectIcon
              monogram={project.icon || projectMonogram(project.title)}
              colorKey={projectColorKey(project)}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-body font-semibold text-foreground">
                {project.title}
              </div>
              <div className="truncate font-mono text-micro tabular-nums text-muted-foreground">
                {activeCount > 0
                  ? t('projectDoneRunning', {
                      done: doneCount,
                      total: totalCount,
                      running: activeCount,
                    })
                  : t('projectDoneSummary', { done: doneCount, total: totalCount })}
              </div>
            </div>
          </div>
          <Progress
            variant="bar-only"
            value={progressValue}
            tone="primary"
            track="card"
            label={project.title}
          />
        </div>

        <dl className="flex flex-col gap-1.5 text-caption">
          <div className="flex items-center gap-2.5">
            <dt className="w-15 shrink-0 text-muted-foreground">{t('statusLabel')}</dt>
            <dd className="min-w-0 flex-1">
              <Select
                value={project.status}
                onValueChange={handleStatusChange}
                options={statusOptions}
                size="sm"
                appearance="inline"
                aria-label={t('statusLabel')}
                selectedLabel={
                  <Badge
                    variant={projectStatusBadgeVariant(project.status)}
                    size="xs"
                    className="gap-1.5"
                  >
                    <span
                      aria-hidden="true"
                      className="size-1.5 shrink-0 rounded-full bg-current"
                    />
                    <span>{t(currentStatusEntry.key)}</span>
                  </Badge>
                }
              />
            </dd>
          </div>
          <div className="flex items-center gap-2.5">
            <dt className="w-15 shrink-0 text-muted-foreground">{t('priorityLabel')}</dt>
            <dd className="min-w-0 flex-1">
              <IssuePrioritySelect
                value={project.priority}
                onChange={handlePriorityChange}
                size="sm"
                appearance="inline"
              />
            </dd>
          </div>
          <div className="flex items-center gap-2.5">
            <dt className="w-15 shrink-0 text-muted-foreground">{t('leadLabel')}</dt>
            <dd className="min-w-0 flex-1 truncate font-medium text-foreground">{leadName}</dd>
          </div>
          <div className="flex items-center gap-2.5">
            <dt className="w-15 shrink-0 text-muted-foreground">{t('targetLabel')}</dt>
            <dd className="min-w-0 flex-1 truncate font-mono text-caption tabular-nums text-foreground/80">
              {targetRange || '—'}
            </dd>
          </div>
        </dl>

        {project.description.trim() && (
          <p className="text-caption leading-snug text-foreground/80">{project.description}</p>
        )}

        <Separator />

        <ProjectDirectoriesSection project={project} />
      </div>
    </div>
  );
});
