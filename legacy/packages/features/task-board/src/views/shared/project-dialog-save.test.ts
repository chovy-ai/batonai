import { describe, expect, it, vi } from 'vitest';
import type { ITaskBoardService, Project } from '../../task-board/task-board.interface';
import { saveProjectForm } from './project-dialog-save';

function makeExistingProject(overrides: Partial<Project> = {}): Project {
  return {
    projectId: 'proj-1',
    title: 'Core',
    description: 'Initial',
    icon: 'folder',
    status: 'active',
    priority: 'medium',
    resources: [
      {
        resourceId: 'res-old',
        projectId: 'proj-1',
        kind: 'local_directory',
        path: '/Users/dev/repo-a',
        label: 'repo-a',
        executionMode: 'worktree',
        position: 0,
        createdAt: '2026-11-26T10:00:00Z',
        updatedAt: '2026-11-26T10:00:00Z',
      },
    ],
    listSeq: 1,
    createdAt: '2026-11-26T10:00:00Z',
    updatedAt: '2026-11-26T10:00:00Z',
    ...overrides,
  };
}

describe('saveProjectForm', () => {
  it('rolls back newly created project when binding its directory fails', async () => {
    const deleteProject = vi.fn().mockResolvedValue(undefined);
    const service = {
      createProject: vi.fn().mockResolvedValue(makeExistingProject({ projectId: 'proj-new' })),
      addProjectResource: vi.fn().mockRejectedValue(new Error('requires git repo')),
      deleteProject,
    } as unknown as ITaskBoardService;

    await expect(
      saveProjectForm(service, {
        title: 'Broken Project',
        description: '',
        status: 'active',
        directoryPath: '/tmp/not-a-git-repo',
        executionMode: 'worktree',
      }),
    ).rejects.toThrow('requires git repo');

    expect(deleteProject).toHaveBeenCalledWith('proj-new');
  });

  it('preserves original directory resource when replacing directory fails during edit', async () => {
    const existing = makeExistingProject();
    const deleteProjectResource = vi.fn().mockResolvedValue(undefined);
    const updateProject = vi.fn().mockResolvedValue(existing);
    const service = {
      probeDirectory: vi.fn().mockResolvedValue({
        path: '/tmp/plain-dir',
        isGitRepo: false,
        gitRoot: '',
        hasHead: false,
        supportsWorktree: false,
        recommendedExecutionMode: 'in_place',
      }),
      addProjectResource: vi.fn().mockRejectedValue(new Error('requires git repo')),
      deleteProjectResource,
      updateProject,
    } as unknown as ITaskBoardService;

    await expect(
      saveProjectForm(
        service,
        {
          title: 'Core Renamed',
          description: 'Updated',
          status: 'active',
          directoryPath: '/tmp/plain-dir',
          executionMode: 'worktree',
        },
        existing,
      ),
    ).rejects.toThrow('requires git repo');

    expect(deleteProjectResource).not.toHaveBeenCalled();
    expect(updateProject).not.toHaveBeenCalled();
  });

  it('adds the new resource before removing the old one when changing directory on edit', async () => {
    const existing = makeExistingProject();
    const calls: string[] = [];
    const service = {
      probeDirectory: vi.fn().mockImplementation(async () => {
        calls.push('probe');
        return {
          path: '/Users/dev/repo-b',
          isGitRepo: true,
          gitRoot: '/Users/dev/repo-b',
          hasHead: true,
          supportsWorktree: true,
          recommendedExecutionMode: 'worktree',
        };
      }),
      addProjectResource: vi.fn().mockImplementation(async () => {
        calls.push('add');
        return { resourceId: 'res-new' };
      }),
      deleteProjectResource: vi.fn().mockImplementation(async () => {
        calls.push('delete');
      }),
      updateProject: vi.fn().mockImplementation(async () => {
        calls.push('update');
        return existing;
      }),
    } as unknown as ITaskBoardService;

    await saveProjectForm(
      service,
      {
        title: 'Core',
        description: 'Initial',
        status: 'active',
        directoryPath: '/Users/dev/repo-b/',
        executionMode: 'worktree',
      },
      existing,
    );

    expect(calls).toEqual(['probe', 'add', 'delete', 'update']);
  });

  it('updates execution mode in place when probed canonical path matches existing resource', async () => {
    const existing = makeExistingProject();
    const updateProjectResource = vi.fn().mockResolvedValue(existing.resources[0]);
    const addProjectResource = vi.fn();
    const deleteProjectResource = vi.fn();
    const service = {
      probeDirectory: vi.fn().mockResolvedValue({
        path: '/Users/dev/repo-a',
        isGitRepo: true,
        gitRoot: '/Users/dev/repo-a',
        hasHead: true,
        supportsWorktree: true,
        recommendedExecutionMode: 'worktree',
      }),
      updateProjectResource,
      addProjectResource,
      deleteProjectResource,
      updateProject: vi.fn().mockResolvedValue(existing),
    } as unknown as ITaskBoardService;

    await saveProjectForm(
      service,
      {
        title: 'Core',
        description: 'Initial',
        status: 'active',
        directoryPath: '/Users/dev/repo-a/',
        executionMode: 'in_place',
      },
      existing,
    );

    expect(addProjectResource).not.toHaveBeenCalled();
    expect(deleteProjectResource).not.toHaveBeenCalled();
    expect(updateProjectResource).toHaveBeenCalledWith('proj-1', 'res-old', {
      executionMode: 'in_place',
    });
  });
});
