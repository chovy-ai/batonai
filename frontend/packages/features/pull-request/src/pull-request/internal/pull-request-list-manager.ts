import { Disposable } from '@batonai/bedrock/dispose';
import {
  type FolderProject,
  type GitHubCheckRun,
  type GitHubLabel,
  type GitHubPullRequest,
  IAgentConversationDataService,
  IGithubAuthDataService,
  IGithubPullRequestDataService,
  IGithubRepoDataService,
  IPullRequestPresentationDataService,
  type PullRequestListPreferences,
  type PullRequestRef,
  type PullRequestSavedView,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type {
  PullRequestPartialError,
  PullRequestQuickAction,
  ResolvedGitHubRepository,
  UnavailableProjectInfo,
} from '../contract/pull-request.interface';
import { formatPullRequestKey, formatRepoKey, pullRequestRefFromItem } from './pull-request-keys';
import { createPullRequestOverride, settlePullRequestOverrides } from './pull-request-list-logic';
import type { PullRequestListModel } from './pull-request-list-model';
import type { PullRequestModel } from './pull-request-model';
import { syncQueryWithMenuChange } from './pull-request-query';

const MAX_CONCURRENCY = 4;
const STALE_LIST_TTL_MS = 60_000;
const PAGE_SIZE = 50;

interface RepoPageCursor {
  readonly nextPage: number;
  readonly endCursor: string;
  readonly hasNextPage: boolean;
}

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

function apiStatusForListState(
  state: PullRequestListPreferences['state'],
): 'open' | 'closed' | 'all' {
  if (state === 'merged') {
    return 'closed';
  }
  return state;
}

function deduplicatePullRequests(items: readonly GitHubPullRequest[]): GitHubPullRequest[] {
  const byKey = new Map<string, GitHubPullRequest>();
  for (const pr of items) {
    byKey.set(formatPullRequestKey(pullRequestRefFromItem(pr)), pr);
  }
  return [...byKey.values()];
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
  private overrideToken = 0;
  private disposed = false;
  private readonly repoPages = new Map<string, RepoPageCursor>();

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
      const isAuthenticated = (status: string) => status === 'logged_in' || status === 'active';
      const activeAccount =
        auth.accounts.find((account) => account.active && isAuthenticated(account.status)) ??
        auth.accounts.find((account) => isAuthenticated(account.status));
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
      const { repositories, failedPaths, unavailableProjects } = await this.resolveProjects(
        snapshot.projects,
      );
      if (generation !== this.loadGeneration || this.disposed) {
        return;
      }
      runInAction(() => {
        this.rootModel.repositories = repositories;
        this.rootModel.failedProjectPaths = failedPaths;
        this.rootModel.unavailableProjects = unavailableProjects;
        this.rootModel.availability = repositories.length > 0 ? 'ready' : 'no_repository';
      });
      if (repositories.length === 0) {
        this.repoPages.clear();
        runInAction(() => {
          this.listModel.items = [];
          this.listModel.partialErrors = [];
          this.listModel.hasMore = false;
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

  async loadMore(): Promise<void> {
    if (this.listModel.loadingMore || this.listModel.loading || !this.listModel.hasMore) {
      return;
    }
    const targets = this.rootModel.repositories.filter((entry) => {
      const page = this.repoPages.get(entry.key);
      return page?.hasNextPage === true && (page.endCursor !== '' || page.nextPage > 1);
    });
    if (targets.length === 0) {
      runInAction(() => {
        this.listModel.hasMore = false;
      });
      return;
    }

    const generation = this.loadGeneration;
    runInAction(() => {
      this.listModel.loadingMore = true;
    });

    const apiStatus = apiStatusForListState(this.listModel.preferences.state);
    const results = await runWithConcurrency(targets, MAX_CONCURRENCY, async (entry) => {
      const cursor = this.repoPages.get(entry.key);
      const page = cursor?.nextPage && cursor.nextPage > 1 ? cursor.nextPage : 2;
      const prResult = await Promise.allSettled([
        this.prData.list(entry.repo, {
          status: apiStatus,
          sort: 'updated',
          direction: 'desc',
          page: { page: cursor?.endCursor ? 1 : page, perPage: PAGE_SIZE },
          cursor: cursor?.endCursor || undefined,
          includeStats: true,
        }),
      ]);
      return { entry, prResult: prResult[0] };
    });

    if (generation !== this.loadGeneration || this.disposed) {
      return;
    }

    const appended: GitHubPullRequest[] = [...this.listModel.items];
    const nextPartialErrors: PullRequestPartialError[] = [];

    for (const { entry, prResult } of results) {
      if (prResult.status === 'fulfilled') {
        appended.push(...prResult.value.pullRequests);
        this.repoPages.set(entry.key, {
          nextPage: prResult.value.pageInfo.nextPage,
          endCursor: prResult.value.pageInfo.endCursor,
          hasNextPage: prResult.value.pageInfo.hasNextPage,
        });
      } else {
        nextPartialErrors.push({
          repositoryKey: entry.key,
          fullName: entry.fullName,
          message: errorMessage(prResult.reason),
        });
      }
    }

    const deduped = deduplicatePullRequests(appended);
    const hasMore = [...this.repoPages.values()].some((page) => page.hasNextPage);
    runInAction(() => {
      this.listModel.items = deduped;
      this.listModel.partialErrors = nextPartialErrors;
      this.listModel.hasMore = hasMore;
      this.listModel.loadingMore = false;
    });
  }

  updatePreferences(patch: Partial<PullRequestListPreferences>): void {
    const prevApiStatus = apiStatusForListState(this.listModel.preferences.state);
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
    const nextApiStatus = apiStatusForListState(next.state);
    if (patch.state && nextApiStatus !== prevApiStatus && this.rootModel.availability === 'ready') {
      void this.refreshRepositories();
    }
  }

  applyFiltersFromMenu(patch: Partial<PullRequestListPreferences>): void {
    const syncedPatch = syncQueryWithMenuChange(this.listModel.preferences, patch);
    this.updatePreferences(syncedPatch);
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

  saveSavedViews(views: readonly PullRequestSavedView[]): void {
    runInAction(() => {
      this.listModel.savedViews = [...views];
    });
    try {
      this.presentationData.saveSavedViews(views);
    } catch {
      // Ignore storage persistence errors.
    }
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
      this.syncTabMetadata(updated);
    });
  }

  async loadRowChecks(ref: PullRequestRef): Promise<readonly GitHubCheckRun[]> {
    const key = formatPullRequestKey(ref);
    if (this.listModel.loadingRowChecks[key]) {
      return this.listModel.rowChecks[key] ?? [];
    }
    runInAction(() => {
      this.listModel.loadingRowChecks = { ...this.listModel.loadingRowChecks, [key]: true };
    });
    try {
      const response = await this.prData.listChecks(ref);
      if (this.disposed) {
        return [];
      }
      runInAction(() => {
        this.listModel.rowChecks = { ...this.listModel.rowChecks, [key]: response.checks };
        this.listModel.loadingRowChecks = { ...this.listModel.loadingRowChecks, [key]: false };
      });
      return response.checks;
    } catch {
      if (!this.disposed) {
        runInAction(() => {
          this.listModel.loadingRowChecks = { ...this.listModel.loadingRowChecks, [key]: false };
        });
      }
      return this.listModel.rowChecks[key] ?? [];
    }
  }

  async runQuickAction(ref: PullRequestRef, action: PullRequestQuickAction): Promise<boolean> {
    const key = formatPullRequestKey(ref);
    const existing = this.listModel.items.find(
      (item) => formatPullRequestKey(pullRequestRefFromItem(item)) === key,
    );
    const token = ++this.overrideToken;
    const optimistic = existing
      ? createPullRequestOverride(existing, action, Date.now(), token)
      : undefined;

    if (optimistic && action !== 'merge') {
      this.setOverride(key, optimistic);
    }
    this.setClosing(key, true);

    try {
      let updated: GitHubPullRequest | undefined;
      if (action === 'close') {
        updated = await this.prData.close(ref);
      } else if (action === 'reopen') {
        updated = await this.prData.reopen(ref);
      } else if (action === 'ready') {
        updated = await this.prData.setDraft(ref, false);
      } else if (action === 'merge') {
        await this.prData.merge(ref, { method: 'squash', deleteBranch: false });
        if (optimistic) {
          this.setOverride(key, optimistic);
        }
        updated = await this.prData.get(ref).catch(() => undefined);
      }
      if (this.disposed) {
        return true;
      }
      if (updated) {
        this.upsertItem(updated);
      }
      return true;
    } catch {
      if (!this.disposed) {
        this.revertOverride(key, token);
      }
      return false;
    } finally {
      if (!this.disposed) {
        this.setClosing(key, false);
      }
    }
  }

  async closeBatch(refs: readonly PullRequestRef[]): Promise<void> {
    await runWithConcurrency(refs, MAX_CONCURRENCY, (ref) => this.runQuickAction(ref, 'close'));
  }

  private setOverride(key: string, override: ReturnType<typeof createPullRequestOverride>): void {
    runInAction(() => {
      const next = new Map(this.listModel.overrides);
      next.set(key, override);
      this.listModel.overrides = next;
    });
  }

  private revertOverride(key: string, token: number): void {
    runInAction(() => {
      const current = this.listModel.overrides.get(key);
      if (current?.token !== token) {
        return;
      }
      const next = new Map(this.listModel.overrides);
      next.delete(key);
      this.listModel.overrides = next;
    });
  }

  private setClosing(key: string, closing: boolean): void {
    runInAction(() => {
      const has = this.listModel.closingKeys.includes(key);
      if (closing && !has) {
        this.listModel.closingKeys = [...this.listModel.closingKeys, key];
      } else if (!closing && has) {
        this.listModel.closingKeys = this.listModel.closingKeys.filter((item) => item !== key);
      }
    });
  }

  private syncTabMetadata(updated: GitHubPullRequest): void {
    const key = formatPullRequestKey(pullRequestRefFromItem(updated));
    const idx = this.rootModel.openTabs.findIndex((tab) => tab.id === key);
    if (idx < 0) {
      return;
    }
    const current = this.rootModel.openTabs[idx];
    if (!current) {
      return;
    }
    const nextTabs = [...this.rootModel.openTabs];
    nextTabs[idx] = {
      ...current,
      title: updated.title,
      status: updated.status,
      isDraft: updated.isDraft,
    };
    this.rootModel.openTabs = nextTabs;
  }

  private async resolveProjects(projects: readonly FolderProject[]): Promise<{
    repositories: ResolvedGitHubRepository[];
    failedPaths: string[];
    unavailableProjects: UnavailableProjectInfo[];
  }> {
    const failedPaths: string[] = [];
    const unavailableProjects: UnavailableProjectInfo[] = [];
    const byKey = new Map<string, { repo: ResolvedGitHubRepository; projectIds: string[] }>();

    const resolutions = await runWithConcurrency(projects, MAX_CONCURRENCY, async (project) => {
      try {
        const resolution = await this.repoData.resolveLocal(project.path);
        return { project, resolution, reason: undefined };
      } catch (error) {
        return { project, resolution: undefined, reason: errorMessage(error) };
      }
    });

    for (const { project, resolution, reason } of resolutions) {
      const primary = resolution?.primary ?? resolution?.candidates[0]?.repo;
      if (!primary) {
        failedPaths.push(project.path);
        unavailableProjects.push({
          id: project.id,
          title: project.title,
          path: project.path,
          iconDataUrl: project.iconDataUrl,
          reason: reason || 'No GitHub remote found',
        });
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
    return { repositories, failedPaths, unavailableProjects };
  }

  private async fetchAllRepositories(
    repositories: readonly ResolvedGitHubRepository[],
    generation: number,
  ): Promise<void> {
    const apiStatus = apiStatusForListState(this.listModel.preferences.state);
    const results = await runWithConcurrency(repositories, MAX_CONCURRENCY, async (entry) => {
      const [prResult, labelResult] = await Promise.allSettled([
        this.prData.list(entry.repo, {
          status: apiStatus,
          sort: 'updated',
          direction: 'desc',
          page: { page: 1, perPage: PAGE_SIZE },
          includeStats: true,
        }),
        this.repoData.listLabels(entry.repo, { page: 1, perPage: 100 }),
      ]);
      return { entry, prResult, labelResult };
    });
    if (generation !== this.loadGeneration || this.disposed) {
      return;
    }

    this.repoPages.clear();
    const merged: GitHubPullRequest[] = [];
    const partialErrors: PullRequestPartialError[] = [];
    const nextLabels: Record<string, readonly GitHubLabel[]> = {
      ...this.listModel.repoLabels,
    };

    for (const { entry, prResult, labelResult } of results) {
      if (prResult.status === 'fulfilled') {
        merged.push(...prResult.value.pullRequests);
        this.repoPages.set(entry.key, {
          nextPage: prResult.value.pageInfo.nextPage,
          endCursor: prResult.value.pageInfo.endCursor,
          hasNextPage: prResult.value.pageInfo.hasNextPage,
        });
      } else {
        partialErrors.push({
          repositoryKey: entry.key,
          fullName: entry.fullName,
          message: errorMessage(prResult.reason),
        });
      }
      if (labelResult.status === 'fulfilled') {
        nextLabels[entry.key] = labelResult.value.labels;
      }
    }

    const deduped = deduplicatePullRequests(merged);
    const settledOverrides = settlePullRequestOverrides(
      this.listModel.overrides,
      deduped,
      Date.now(),
    );
    const hasMore = [...this.repoPages.values()].some((page) => page.hasNextPage);

    runInAction(() => {
      this.listModel.items = deduped;
      this.listModel.overrides = settledOverrides;
      this.listModel.repoLabels = nextLabels;
      this.listModel.partialErrors = partialErrors;
      this.listModel.hasMore = hasMore;
      this.listModel.error =
        deduped.length === 0 && partialErrors.length > 0 ? partialErrors[0]?.message : undefined;
      this.listModel.loading = false;
      this.listModel.refreshing = false;
      this.listModel.lastLoadedAt = Date.now();
    });
  }
}
