import type { Project, ProjectIssueStats, ProjectStatus } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IProjectCatalogModel, LoadStatus, TaskBoardError } from '../task-board.interface';

export class ProjectCatalogModel implements IProjectCatalogModel {
  readonly projects = new Map<string, Project>();
  readonly deleted = new Map<string, number>();
  readonly stats = new Map<string, ProjectIssueStats>();
  listSeq = 0;
  status: LoadStatus = 'idle';
  error: TaskBoardError | undefined = undefined;
  includeArchived = false;
  query = '';
  statusFilter: ProjectStatus | 'all' = 'all';

  constructor() {
    makeAutoObservable(this, {
      projects: observable.shallow,
      deleted: observable.shallow,
      stats: observable.shallow,
      error: observable.ref,
    });
  }

  get orderedProjects(): readonly Project[] {
    return [...this.projects.values()].sort((a, b) => {
      const archivedDiff = Number(Boolean(a.archivedAt)) - Number(Boolean(b.archivedAt));
      if (archivedDiff !== 0) {
        return archivedDiff;
      }
      return b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title);
    });
  }

  get activeProjects(): readonly Project[] {
    return this.orderedProjects.filter((project) => !project.archivedAt);
  }

  get archivedCount(): number {
    let count = 0;
    for (const project of this.projects.values()) {
      if (project.archivedAt) {
        count++;
      }
    }
    return count;
  }

  get filteredProjects(): readonly Project[] {
    const search = this.query.trim().toLowerCase();
    return this.orderedProjects.filter((project) => {
      if (!this.includeArchived && project.archivedAt) {
        return false;
      }
      if (this.statusFilter !== 'all' && project.status !== this.statusFilter) {
        return false;
      }
      if (!search) {
        return true;
      }
      return (
        project.title.toLowerCase().includes(search) ||
        project.description.toLowerCase().includes(search) ||
        project.resources.some(
          (res) =>
            res.label.toLowerCase().includes(search) || res.path.toLowerCase().includes(search),
        )
      );
    });
  }
}
