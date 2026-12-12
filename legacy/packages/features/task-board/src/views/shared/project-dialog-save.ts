import type {
  ITaskBoardService,
  Project,
  ProjectExecutionMode,
  ProjectStatus,
} from '../../task-board/task-board.interface';

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'active',
  'planned',
  'backlog',
  'paused',
  'completed',
  'cancelled',
];

export const PROJECT_STATUS_KEY = {
  active: 'projectStatusActive',
  planned: 'projectStatusPlanned',
  backlog: 'projectStatusBacklog',
  paused: 'projectStatusPaused',
  completed: 'projectStatusCompleted',
  cancelled: 'projectStatusCancelled',
} as const;

export interface ProjectFormValues {
  readonly title: string;
  readonly description: string;
  readonly status: ProjectStatus;
  readonly directoryPath: string;
  readonly executionMode: ProjectExecutionMode;
}

async function syncProjectResource(
  service: ITaskBoardService,
  project: Project,
  trimmedPath: string,
  executionMode: ProjectExecutionMode,
): Promise<void> {
  const existing = project.resources[0];
  if (!existing) {
    if (trimmedPath) {
      await service.addProjectResource(project.projectId, {
        kind: 'local_directory',
        path: trimmedPath,
        executionMode,
      });
    }
    return;
  }
  if (!trimmedPath) {
    await service.deleteProjectResource(project.projectId, existing.resourceId);
    return;
  }
  if (trimmedPath !== existing.path) {
    const probe = await service.probeDirectory(trimmedPath);
    if (probe.path === existing.path) {
      if (executionMode !== existing.executionMode) {
        await service.updateProjectResource(project.projectId, existing.resourceId, {
          executionMode,
        });
      }
      return;
    }
    await service.addProjectResource(project.projectId, {
      kind: 'local_directory',
      path: probe.path,
      executionMode,
    });
    await service.deleteProjectResource(project.projectId, existing.resourceId);
    return;
  }
  if (executionMode !== existing.executionMode) {
    await service.updateProjectResource(project.projectId, existing.resourceId, { executionMode });
  }
}

export async function saveProjectForm(
  service: ITaskBoardService,
  values: ProjectFormValues,
  project?: Project,
): Promise<Project> {
  const trimmedTitle = values.title.trim();
  const trimmedPath = values.directoryPath.trim();
  if (project) {
    await syncProjectResource(service, project, trimmedPath, values.executionMode);
    return service.updateProject(project.projectId, {
      title: trimmedTitle,
      description: values.description.trim(),
      status: values.status,
    });
  }

  const saved = await service.createProject({
    title: trimmedTitle,
    description: values.description.trim() || undefined,
    status: values.status,
  });
  if (trimmedPath) {
    try {
      await service.addProjectResource(saved.projectId, {
        kind: 'local_directory',
        path: trimmedPath,
        executionMode: values.executionMode,
      });
    } catch (error) {
      await service.deleteProject(saved.projectId).catch(() => {});
      throw error;
    }
  }
  return saved;
}

export async function pickProjectDirectory(service: ITaskBoardService): Promise<
  | {
      readonly path: string;
      readonly folderName?: string;
      readonly recommendedExecutionMode?: ProjectExecutionMode;
    }
  | undefined
> {
  const path = await service.chooseDirectory();
  if (!path) {
    return undefined;
  }
  const folderName = path
    .split(/[/\\]+/)
    .filter(Boolean)
    .at(-1);
  try {
    const probe = await service.probeDirectory(path);
    return { path, folderName, recommendedExecutionMode: probe.recommendedExecutionMode };
  } catch {
    return { path, folderName };
  }
}
