import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { ChevronDown, ChevronRight, FolderPlus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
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
  const [expanded, setExpanded] = useState(true);
  const toggle = usePersistCallback(() => setExpanded((value) => !value));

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
      <div className="flex items-center justify-between gap-2">
        <Button variant="subtle" size="task-row" aria-expanded={expanded} onClick={toggle}>
          <span className="-translate-y-(--baton-task-text-baseline-offset) text-task-property font-semibold">
            {t('localDirectoriesHeading')}
          </span>
          {expanded ? (
            <ChevronDown size={12} aria-hidden="true" />
          ) : (
            <ChevronRight size={12} aria-hidden="true" />
          )}
        </Button>
        <span className="translate-y-0.25 font-mono text-task-code leading-4 tabular-nums text-muted-foreground">
          {t('boundCount', { count: project.resources.length })}
        </span>
      </div>

      {expanded && (
        <div className="flex flex-col gap-3">
          {project.resources.map((resource) => (
            <ProjectDirectoryCard
              key={resource.resourceId}
              resource={resource}
              onChangeMode={handleChangeMode}
              onRemove={handleRemoveDirectory}
            />
          ))}
        </div>
      )}

      {expanded && (
        <div className="grid pt-1">
          <Button variant="outline" size="directory-action" onClick={handleBindDirectory}>
            <FolderPlus size={15} aria-hidden="true" className="size-3.75" />
            <span className="translate-y-px text-label">{t('bindLocalDirectory')}</span>
          </Button>
        </div>
      )}
    </section>
  );
});
