import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import {
  ITaskBoardService,
  type Project,
  type ProjectExecutionMode,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { ProjectDirectoryCard } from './project-directory-card';

export interface ProjectDirectoriesSectionProps {
  readonly project: Project;
}

export const ProjectDirectoriesSection = observer(function ProjectDirectoriesSection({
  project,
}: ProjectDirectoriesSectionProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);

  const handleChangeMode = usePersistCallback(
    (resourceId: string, executionMode: ProjectExecutionMode) => {
      void service.updateProjectResource(project.projectId, resourceId, { executionMode });
    },
  );

  const handleRemoveDirectory = usePersistCallback((resourceId: string) => {
    void service.deleteProjectResource(project.projectId, resourceId);
  });

  const handleBindDirectory = usePersistCallback(() => {
    void service.chooseDirectory().then(async (pickedPath) => {
      if (!pickedPath) {
        return;
      }
      const probe = await service.probeDirectory(pickedPath).catch(() => undefined);
      const label = pickedPath.replaceAll('\\', '/').replace(/\/+$/, '').split('/').pop() || '';
      await service.addProjectResource(project.projectId, {
        kind: 'local_directory',
        path: pickedPath,
        label,
        executionMode: probe?.recommendedExecutionMode ?? 'in_place',
      });
    });
  });

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h3 className="text-task-body leading-4 font-semibold text-foreground">
          {t('localDirectoriesHeading')}
        </h3>
        <span className="translate-y-0.25 font-mono text-task-code leading-4 tabular-nums text-muted-foreground">
          {t('boundCount', { count: project.resources.length })}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {project.resources.map((resource) => (
          <ProjectDirectoryCard
            key={resource.resourceId}
            resource={resource}
            onChangeMode={handleChangeMode}
            onRemove={handleRemoveDirectory}
          />
        ))}
      </div>

      <div className="grid pt-1">
        <Button variant="outline" size="sm" onClick={handleBindDirectory}>
          <Plus size={13} aria-hidden="true" className="size-3.25" />
          <span className="text-task-body">{t('bindLocalDirectory')}</span>
        </Button>
      </div>
    </section>
  );
});
