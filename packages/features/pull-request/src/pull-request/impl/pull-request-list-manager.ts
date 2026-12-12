import { Disposable } from '@batonai/bedrock/dispose';
import {
  type FolderProject,
  type GitHubPullRequest,
  IAgentConversationDataService,
  IGithubAuthDataService,
  IGithubPullRequestDataService,
  IGithubRepoDataService,
  IPullRequestPresentationDataService,
  type PullRequestListPreferences,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type { ResolvedGitHubRepository } from '../pull-request.interface';
import { formatPullRequestKey, formatRepoKey, pullRequestRefFromItem } from './pull-request-keys';
import type { PullRequestListModel } from './pull-request-list-model';
import type { PullRequestModel } from './pull-request-model';

const MAX_CONCURRENCY = 4;
const STALE_LIST_TTL_MS = 60_000;

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runWorker = async (): Promise<void> => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      const item = items[index];
      if (item !== undefined) {
        results[index] = await worker(item);
      }
    }
  };
  const count = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, () => runWorker()));
  return results;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class PullRequestListManager extends Disposable {
  static readonly deps = [
    IGithubAuthDataService,
    IGithubRepoDataService,
    IGithubPullRequestDataService,
    IAgentConversationDataService,
    IPullRequestPresentationDataService,
  ] as const;

  private loadGeneration = 0;
  private disposed = false;

  constructor(
    private readonly rootModel: PullRequestModel,
    private readonly listModel: PullRequestListModel,
    private readonly authData: IGithubAuthDataService,
    private readonly repoData: IGithubRepoDataService,
    private readonly prData: IGithubPullRequestDataService,
    private readonly conversationData: IAgentConversationDataService,
    private readonly presentationData: IPullRequestPresentationDataService,
  ) {
    super();
  }

  override dispose(): void {
    this.disposed = true;
    super.dispose();
  }

  shouldAutoRefresh(): boolean {
    if (this.rootModel.availability !== 'ready') {
      return true;
    }
    const loadedAt = this.listModel.lastLoadedAt;
    return loadedAt === undefined || Date.now() - loadedAt > STALE_LIST_TTL_MS;
  }

  async checkAvailabilityAndLoad(): Promise<void> {
    const generation = ++this.loadGeneration;
    runInAction(() => {
      if (this.listModel.items.length === 0) {
        this.rootModel.availability = 'checking';
        this.listModel.loading = true;
      } else {
        this.listModel.refreshing = true;
      }
      this.listModel.error = undefined;
    });

    try {
      const auth = await this.authData.getStatus();
      if (generation !== this.loadGeneration || this.disposed) {
        return;
      }
      const activeAccount =
        auth.accounts.find((account) => account.active && account.status === 'logged_in') ??
        auth.accounts.find((account) => account.status === 'logged_in');
      runInAction(() => {
        this.rootModel.authStatus = auth;
        this.rootModel.activeAccountLogin = activeAccount?.login;
        this.listModel.activeAccountLogin = activeAccount?.login;
      });
      if (!auth.installed) {
        runInAction(() => {
          this.rootModel.availability = 'gh_missing';
          this.listModel.loading = false;
          this.listModel.refreshing = false;
        });
        return;
      }
      if (!activeAccount) {
        runInAction(() => {
          this.rootModel.availability = 'unauthenticated';
          this.listModel.loading = false;
          this.listModel.refreshing = false;
        });
        return;
      }

      const snapshot = await this.conversationData.listConversations();
      if (generation !== this.loadGeneration || this.disposed) {
        return;
      }
      const { repositories, failedPaths } = await this.resolveProjects(snapshot.projects);
      if (generation !== this.loadGeneration || this.disposed) {
        return;
      }
      runInAction(() => {
        this.rootModel.repositories = repositories;
        this.rootModel.failedProjectPaths = failedPaths;
        this.rootModel.availability = repositories.length > 0 ? 'ready' : 'no_repository';
      });
      if (repositories.length === 0) {
        runInAction(() => {
          this.listModel.items = [];
          this.listModel.loading = false;
          this.listModel.refreshing = false;
          this.listModel.lastLoadedAt = Date.now();
        });
        return;
      }

      await this.fetchAllRepositories(repositories, generation);
    } catch (error) {
      if (generation !== this.loadGeneration || this.disposed) {
        return;
      }
      runInAction(() => {
        this.listModel.error = errorMessage(error);
        this.listModel.loading = false;
        this.listModel.refreshing = false;
      });
    }
  }

  async refreshRepositories(): Promise<void> {
    if (this.rootModel.availability !== 'ready' || this.rootModel.repositories.length === 0) {
      await this.checkAvailabilityAndLoad();
      return;
    }
    const generation = ++this.loadGeneration;
    runInAction(() => {
      this.listModel.refreshing = true;
      this.listModel.error = undefined;
    });
    await this.fetchAllRepositories(this.rootModel.repositories, generation);
  }

  updatePreferences(patch: Partial<PullRequestListPreferences>): void {
    const prevState = this.listModel.preferences.state;
    const next: PullRequestListPreferences = {
      ...this.listModel.preferences,
      ...patch,
    };
    runInAction(() => {
      this.listModel.preferences = next;
    });
    try {
      this.presentationData.saveListPreferences(next);
    } catch {
      // Ignore storage persistence errors.
    }
    if (patch.state && patch.state !== prevState && this.rootModel.availability === 'ready') {
      void this.refreshRepositories();
    }
  }

  resetFilters(): void {
    this.updatePreferences({
      state: 'open',
      involvement: 'all',
      repositoryKey: '',
      author: '',
      labels: [],
      reviewStatus: 'all',
      checksStatus: 'all',
      draft: 'all',
      searchQuery: '',
    });
  }

  upsertItem(updated: GitHubPullRequest): void {
    const key = formatPullRequestKey(pullRequestRefFromItem(updated));
    runInAction(() => {
      const existingIndex = this.listModel.items.findIndex(
        (item) => formatPullRequestKey(pullRequestRefFromItem(item)) === key,
      );
      if (existingIndex >= 0) {
        const next = [...this.listModel.items];
        next[existingIndex] = updated;
        this.listModel.items = next;
      } else {
        this.listModel.items = [updated, ...this.listModel.items];
      }
    });
  }

  private async resolveProjects(projects: readonly FolderProject[]): Promise<{
    repositories: ResolvedGitHubRepository[];
    failedPaths: string[];
  }> {
    const failedPaths: string[] = [];
    const byKey = new Map<string, { repo: ResolvedGitHubRepository; projectIds: string[] }>();

    const resolutions = await runWithConcurrency(projects, MAX_CONCURRENCY, async (project) => {
      try {
        const resolution = await this.repoData.resolveLocal(project.path);
        return { project, resolution };
      } catch {
        return { project, resolution: undefined };
      }
    });

    for (const { project, resolution } of resolutions) {
      const primary = resolution?.primary ?? resolution?.candidates[0]?.repo;
      if (!primary) {
        failedPaths.push(project.path);
        continue;
      }
      const key = formatRepoKey(primary);
      const existing = byKey.get(key);
      if (existing) {
        existing.projectIds.push(project.id);
      } else {
        byKey.set(key, {
          projectIds: [project.id],
          repo: {
            key,
            repo: primary,
            fullName: `${primary.owner}/${primary.repo}`,
            projectIds: [project.id],
            projectTitle: project.title,
            iconDataUrl: project.iconDataUrl,
          },
        });
      }
    }

    const repositories = [...byKey.values()].map(({ repo, projectIds }) => ({
      ...repo,
      projectIds,
    }));
    return { repositories, failedPaths };
  }

  private async fetchAllRepositories(
    repositories: readonly ResolvedGitHubRepository[],
    generation: number,
  ): Promise<void> {
    const state = this.listModel.preferences.state;
    const results = await runWithConcurrency(repositories, MAX_CONCURRENCY, async (entry) => {
      const [prResult, labelResult] = await Promise.allSettled([
        this.prData.list(entry.repo, {
          status: state,
          sort: 'updated',
          direction: 'desc',
          page: { page: 1, perPage: 50 },
        }),
        this.repoData.listLabels(entry.repo, { page: 1, perPage: 100 }),
      ]);
      return { key: entry.key, prResult, labelResult };
    });
    if (generation !== this.loadGeneration || this.disposed) {
      return;
    }

    const merged: GitHubPullRequest[] = [];
    const errors: string[] = [];
    const nextLabels: Record<string, readonly import('@batonai/data-service').GitHubLabel[]> = {
      ...this.listModel.repoLabels,
    };

    for (const { key, prResult, labelResult } of results) {
      if (prResult.status === 'fulfilled') {
        merged.push(...prResult.value.pullRequests);
      } else {
        errors.push(errorMessage(prResult.reason));
      }
      if (labelResult.status === 'fulfilled') {
        nextLabels[key] = labelResult.value.labels;
      }
    }

    runInAction(() => {
      this.listModel.items = merged;
      this.listModel.repoLabels = nextLabels;
      this.listModel.error = merged.length === 0 && errors.length > 0 ? errors[0] : undefined;
      this.listModel.loading = false;
      this.listModel.refreshing = false;
      this.listModel.lastLoadedAt = Date.now();
    });
  }
}
