import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ProjectIcon, Select, TaskPropertyLabel } from '@batonai/ui/components';
import { Folder } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type { Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { projectColorKey, projectMonogram } from './issue-format';

export const NO_PROJECT_VALUE = '__no_project__';
export const CreateIssueProjectSelect = memo(function CreateIssueProjectSelect({
  projectId,
  projects,
  onProjectChange,
}: {
  readonly projectId: string;
  readonly projects: readonly Project[];
  readonly onProjectChange: (id: string) => void;
}) {
  const t = useTranslator(taskBoardMessages);
  const currentProject = projects.find((project) => project.projectId === projectId);
  const clearProject = usePersistCallback(() => onProjectChange(NO_PROJECT_VALUE));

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
    <TaskPropertyLabel
      label={currentProject.title}
      icon={
        <ProjectIcon
          monogram={currentProject.icon || projectMonogram(currentProject.title)}
          colorKey={projectColorKey(currentProject)}
          size="xs"
        />
      }
    />
  ) : (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
      <Folder size={14} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{t('noProject')}</span>
    </span>
  );

  return (
    <Select
      value={projectId}
      onValueChange={onProjectChange}
      options={projectOptions}
      size="sm"
      appearance="pill"
      aria-label={t('projectLabel')}
      selectedLabel={selectedProjectLabel}
      clearLabel={t('noProject')}
      onClear={currentProject ? clearProject : undefined}
    />
  );
});
