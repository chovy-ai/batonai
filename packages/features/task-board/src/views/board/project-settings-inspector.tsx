import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Button, Progress, ProjectIcon } from '@batonai/ui/components';
import { X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService, type Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { projectColorKey, projectMonogram } from '../shared/issue-format';
import { ProjectDirectoriesSection } from './project-directories-section';
import { ProjectPropertiesSection } from './project-properties-section';

export interface ProjectSettingsInspectorProps {
  readonly project: Project;
  readonly onClose: () => void;
}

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

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 ring-shadow-divider pl-4 pr-2.25">
        <h2 className="truncate text-body font-semibold text-foreground">
          {t('projectSettingsTitle')}
        </h2>
        <Button size="icon-xs" variant="ghost" aria-label={t('closePanel')} onClick={onClose}>
          <X size={14} aria-hidden="true" />
        </Button>
      </header>

      <div className="baton-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4.5 pb-4">
        <div className="flex flex-col gap-1.75">
          <div className="flex items-start gap-2.5">
            <ProjectIcon
              monogram={project.icon || projectMonogram(project.title)}
              colorKey={projectColorKey(project)}
              size="inspector"
            />
            <div className="min-w-0 flex-1">
              <div className="-translate-y-0.5 truncate text-task-panel-title leading-5 font-semibold text-foreground">
                {project.title}
              </div>
              <div className="-translate-y-px truncate font-mono text-caption leading-4.25 tabular-nums text-muted-foreground">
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
            barSize="compact"
            value={progressValue}
            tone="primary"
            track="meter"
            label={project.title}
          />
        </div>

        {project.description.trim() && (
          <p className="mt-2 -translate-y-px whitespace-pre-line text-task-property leading-4.5 text-subtle-foreground">
            {project.description}
          </p>
        )}
        <ProjectPropertiesSection project={project} />

        <div className="mt-6">
          <ProjectDirectoriesSection project={project} />
        </div>
      </div>
    </div>
  );
});
