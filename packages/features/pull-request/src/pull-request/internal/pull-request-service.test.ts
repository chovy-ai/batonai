import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import {
  type GitHubAuthStatus,
  type GitHubPullRequest,
  IAgentConversationDataService,
  IGithubAuthDataService,
  IGithubPullRequestDataService,
  IGithubRepoDataService,
  IPullRequestPresentationDataService,
  type PullRequestLayoutPreferences,
  type PullRequestListPreferences,
  type PullRequestPendingReviewState,
  type PullRequestSavedView,
  type PullRequestViewedFilesState,
} from '@batonai/data-service';
import { configure } from 'mobx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IPullRequestService } from '../contract/pull-request.interface';
import { PullRequestService } from './pull-request-service';

configure({ enforceActions: 'always' });

const defaultListPrefs: PullRequestListPreferences = {
  state: 'open',
  involvement: 'all',
  repositoryKey: '',
  author: '',
  labels: [],
  reviewStatus: 'all',
  checksStatus: 'all',
  draft: 'all',
  sort: 'ready',
  searchQuery: '',
};

const defaultLayout: PullRequestLayoutPreferences = {
  detailWidth: 760,
  fileTreeOpen: true,
  fileTreeWidth: 240,
  hideTestFiles: false,
  commentFilter: { showBots: false, showResolved: false },
  diffViewMode: 'unified',
  diffWrapLines: false,
};

const samplePr: GitHubPullRequest = {
  host: 'github.com',
  owner: 'chovy-ai',
  repo: 'batonai',
  number: 42,
  nativeRef: 'PR_42',
  htmlUrl: 'https://github.com/chovy-ai/batonai/pull/42',
  title: 'Port PR review UI',
  body: '- [ ] Add tests',
  author: { login: 'octocat', avatarUrl: '', htmlUrl: '' },
  status: 'open',
  isDraft: false,
  baseBranch: 'main',
  headBranch: 'codex/pr-ui',
  headSha: 'sha-42',
  additions: 50,
  deletions: 10,
  changedFiles: 1,
  mergeability: 'mergeable',
  mergeStateStatus: 'clean',
  autoMergeMethod: '',
  checksStatus: 'running',
  reviewStatus: 'pending',
  unresolvedThreadCount: 1,
  commentCount: 1,
  labels: [],
  assignees: [],
  requestedReviewers: [],
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T01:00:00.000Z',
};

function createTestHarness(authStatus: GitHubAuthStatus) {
  let savedListPrefs = defaultListPrefs;
  let savedViews: readonly PullRequestSavedView[] = [];
  let savedLayout = defaultLayout;
  const pendingMap = new Map<string, PullRequestPendingReviewState>();
  const viewedMap = new Map<string, PullRequestViewedFilesState>();

  const listChecks = vi.fn(async () => ({
    headSha: 'sha-42',
    checksStatus: 'running' as const,
    checks: [
      {
        kind: 'check_run',
        nativeRef: 'CR_1',
        jobId: 900,
        checkSuiteId: 100,
        name: 'CI',
        workflowName: 'Frontend',
        status: 'in_progress',
        conclusion: '',
        detailsUrl: 'https://ci',
      },
    ],
  }));
  const getPr = vi.fn(async () => samplePr);
  const mergePr = vi.fn(async () => ({ merged: true, sha: 'merged-sha', message: 'Merged' }));
  const submitReview = vi.fn(async () => ({
    nativeRef: 'PRR_1',
    id: 1,
    decision: 'approved',
    body: 'LGTM',
    commitSha: 'sha-42',
    htmlUrl: '',
  }));
  const updatePr = vi.fn(async (_ref, input: { title?: string; body?: string }) => ({
    ...samplePr,
    title: input.title ?? samplePr.title,
    body: input.body ?? samplePr.body,
  }));

  const registry = new ServiceRegistry()
    .registerInstance(IGithubAuthDataService, {
      _serviceBrand: undefined,
      getStatus: vi.fn(async () => authStatus),
    })
    .registerInstance(IGithubRepoDataService, {
      _serviceBrand: undefined,
      resolveLocal: vi.fn(async (path: string) => ({
        path,
        gitRoot: path,
        currentBranch: 'main',
        primary: { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' },
        candidates: [],
      })),
      get: vi.fn(async () => ({
        host: 'github.com',
        owner: 'chovy-ai',
        repo: 'batonai',
        fullName: 'chovy-ai/batonai',
        nativeRef: 'R_1',
        defaultBranch: 'main',
        isPrivate: false,
        isArchived: false,
        htmlUrl: 'https://github.com/chovy-ai/batonai',
        permissions: { admin: true, maintain: true, push: true, triage: true, pull: true },
      })),
      listLabels: vi.fn(async () => ({
        labels: [{ name: 'feature', color: '0e8a16', description: '' }],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 1 },
      })),
    })
    .registerInstance(IGithubPullRequestDataService, {
      _serviceBrand: undefined,
      list: vi.fn(async () => ({
        pullRequests: [samplePr],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 1 },
      })),
      get: getPr,
      listCommits: vi.fn(async () => ({
        commits: [],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 0 },
      })),
      listFiles: vi.fn(async () => ({
        files: [
          {
            filename: 'src/index.ts',
            previousFilename: '',
            status: 'modified',
            additions: 5,
            deletions: 1,
            changes: 6,
            patch: '@@ -1,1 +1,5 @@\n-a\n+b',
          },
        ],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 1 },
      })),
      getDiff: vi.fn(async () => ({ diff: '', truncated: false })),
      listChecks,
      getJobLog: vi.fn(async () => ({ jobId: 900, content: 'log output', truncated: false })),
      rerunChecks: vi.fn(async () => {}),
      listReviews: vi.fn(async () => ({
        reviews: [],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 0 },
      })),
      listReviewThreads: vi.fn(async () => ({
        reviewThreads: [],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 0 },
      })),
      listComments: vi.fn(async () => ({
        comments: [],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 0 },
      })),
      update: updatePr,
      setLabels: vi.fn(async () => []),
      setDraft: vi.fn(async () => ({ ...samplePr, isDraft: true })),
      close: vi.fn(async () => ({ ...samplePr, status: 'closed' as const })),
      reopen: vi.fn(async () => ({ ...samplePr, status: 'open' as const })),
      merge: mergePr,
      setAutoMerge: vi.fn(async () => ({ ...samplePr, autoMergeMethod: 'squash' })),
      updateBranch: vi.fn(async () => {}),
      submitReview,
      createComment: vi.fn(async () => ({ id: 1, nativeRef: 'C1', body: 'hi', htmlUrl: '' })),
      updateComment: vi.fn(async () => ({ id: 1, nativeRef: 'C1', body: 'edited', htmlUrl: '' })),
      deleteComment: vi.fn(async () => {}),
      replyToReviewThread: vi.fn(async () => ({
        id: 2,
        nativeRef: 'RC2',
        body: 'ok',
        htmlUrl: '',
      })),
      setReviewThreadResolved: vi.fn(async () => ({
        nativeRef: 'T1',
        path: 'src/index.ts',
        line: 1,
        side: 'RIGHT',
        isResolved: true,
        isOutdated: false,
        comments: [],
      })),
      listViewedFiles: vi.fn(async () => ({
        files: [],
        pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 0 },
      })),
      setFilesViewed: vi.fn(async () => [{ path: 'src/index.ts', viewedState: 'viewed' as const }]),
    })
    .registerInstance(IAgentConversationDataService, {
      _serviceBrand: undefined,
      listConversations: vi.fn(async () => ({
        listSeq: 1,
        conversations: [],
        projects: [{ id: 'p1', path: '/work/batonai', title: 'batonai', isDefault: true }],
      })),
    } as unknown as IAgentConversationDataService)
    .registerInstance(IPullRequestPresentationDataService, {
      _serviceBrand: undefined,
      readListPreferences: () => savedListPrefs,
      saveListPreferences: (next) => {
        savedListPrefs = next;
      },
      readSavedViews: () => savedViews,
      saveSavedViews: (next) => {
        savedViews = next;
      },
      readPendingReview: (key) =>
        pendingMap.get(key) ?? {
          event: 'comment',
          reviewBody: '',
          commentBody: '',
          pendingComments: [],
        },
      savePendingReview: (key, state) => {
        pendingMap.set(key, state);
      },
      clearPendingReview: (key) => {
        pendingMap.delete(key);
      },
      readViewedFiles: (key) => viewedMap.get(key),
      saveViewedFiles: (key, state) => {
        viewedMap.set(key, state);
      },
      readLayout: () => savedLayout,
      saveLayout: (next) => {
        savedLayout = next;
      },
    })
    .register(IPullRequestService, PullRequestService);

  const container = new InstantiationService(registry);
  const service = getService(container, IPullRequestService);
  return { container, service, listChecks, submitReview, updatePr, getPr, mergePr };
}

describe('PullRequestService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports gh_missing and unauthenticated availability states', async () => {
    const missing = createTestHarness({ installed: false, ghVersion: '', accounts: [] });
    await missing.service.activate();
    expect(missing.service.model.availability).toBe('gh_missing');
    missing.container.dispose();

    const unauth = createTestHarness({ installed: true, ghVersion: '2.67.0', accounts: [] });
    await unauth.service.activate();
    expect(unauth.service.model.availability).toBe('unauthenticated');
    unauth.container.dispose();
  });

  it('loads repositories, opens detail, polls running checks every 15s, and submits reviews', async () => {
    const { container, service, listChecks, submitReview, updatePr } = createTestHarness({
      installed: true,
      ghVersion: '2.67.0',
      accounts: [
        {
          host: 'github.com',
          login: 'octocat',
          active: true,
          status: 'logged_in',
          gitProtocol: 'https',
          scopes: ['repo'],
          tokenSource: 'keyring',
        },
      ],
    });
    try {
      await service.activate({
        repo: { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' },
        number: 42,
      });
      expect(service.model.availability).toBe('ready');
      expect(service.model.list.items).toHaveLength(1);
      expect(service.model.activeDetail?.pullRequest?.number).toBe(42);
      expect(listChecks).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(15_000);
      expect(listChecks).toHaveBeenCalledTimes(2);

      service.deactivate();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(listChecks).toHaveBeenCalledTimes(2);

      service.addPendingComment('src/index.ts', 2, 'RIGHT', 'Use const');
      expect(service.model.activeDetail?.pendingComments).toHaveLength(1);
      await service.submitReview('approve', 'Looks great');
      expect(submitReview).toHaveBeenCalledTimes(1);
      expect(service.model.activeDetail?.pendingComments).toHaveLength(0);

      service.setFileViewed('src/index.ts', true);
      expect(service.model.activeDetail?.viewedCount).toBe(1);

      await service.toggleDescriptionTask(0, true);
      expect(updatePr).toHaveBeenCalledWith(expect.anything(), { body: '- [x] Add tests' });
    } finally {
      container.dispose();
    }
  });

  it('tracks unseenHeadSha on background refresh, pins merge expectedHeadSha, and advances on acknowledgeNewCommits', async () => {
    const { container, service, getPr, mergePr } = createTestHarness({
      installed: true,
      ghVersion: '2.67.0',
      accounts: [
        {
          host: 'github.com',
          login: 'reviewer-bob',
          active: true,
          status: 'logged_in',
          gitProtocol: 'https',
          scopes: ['repo'],
          tokenSource: 'keyring',
        },
      ],
    });
    try {
      await service.activate({
        repo: { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' },
        number: 42,
      });
      expect(service.model.activeDetail?.seenHeadSha).toBe('sha-42');
      expect(service.model.activeDetail?.unseenHeadSha).toBeUndefined();
      expect(service.model.activeDetail?.viewerReview).toBe('approve');

      getPr.mockResolvedValueOnce({ ...samplePr, headSha: 'sha-99' });
      await service.refreshDetail();
      expect(service.model.activeDetail?.seenHeadSha).toBe('sha-42');
      expect(service.model.activeDetail?.unseenHeadSha).toBe('sha-99');

      await service.merge('squash', false);
      expect(mergePr).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ expectedHeadSha: 'sha-42' }),
      );

      getPr.mockResolvedValueOnce({ ...samplePr, headSha: 'sha-100' });
      await service.refreshDetail();
      getPr.mockResolvedValueOnce({ ...samplePr, headSha: 'sha-100' });
      await service.acknowledgeNewCommits();
      expect(service.model.activeDetail?.seenHeadSha).toBe('sha-100');
      expect(service.model.activeDetail?.unseenHeadSha).toBeUndefined();

      service.setTimelineOrder('oldest');
      expect(service.model.activeDetail?.timelineOrder).toBe('oldest');
    } finally {
      container.dispose();
    }
  });
});
