import type { IDaemonTransportService } from '@batonai/infra';
import {
  CloseGitHubPullRequestDataSchema,
  CreateGitHubPRCommentDataSchema,
  DeleteGitHubPRCommentDataSchema,
  GetGitHubCheckJobLogDataSchema,
  GetGitHubPRDiffDataSchema,
  GetGitHubPullRequestDataSchema,
  GitHubIssueService,
  GitHubPullRequestService,
  ListGitHubPRChecksDataSchema,
  ListGitHubPRCommentsDataSchema,
  ListGitHubPRCommitsDataSchema,
  ListGitHubPRFilesDataSchema,
  ListGitHubPRReviewsDataSchema,
  ListGitHubPRThreadsDataSchema,
  ListGitHubPRViewedFilesDataSchema,
  ListGitHubPullRequestsDataSchema,
  MergeGitHubPullRequestDataSchema,
  ReopenGitHubPullRequestDataSchema,
  ReplyGitHubPRReviewThreadDataSchema,
  RerunGitHubPRChecksDataSchema,
  SetGitHubIssueLabelsDataSchema,
  SetGitHubPRFilesViewedDataSchema,
  SetGitHubPRReviewThreadResolvedDataSchema,
  SetGitHubPullRequestAutoMergeDataSchema,
  SetGitHubPullRequestDraftDataSchema,
  SubmitGitHubPRReviewDataSchema,
  UpdateGitHubPRCommentDataSchema,
  UpdateGitHubPullRequestBranchDataSchema,
  UpdateGitHubPullRequestDataSchema,
} from '@batonai/proto/daemon/v1/github';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { GithubPullRequestDataError } from '../contract/github-pull-request-data.interface';
import { GithubPullRequestDataService } from './github-pull-request-data-service';

const repo = { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' };
const ref = { repo, number: 42 };

const samplePr = {
  host: 'github.com',
  owner: 'chovy-ai',
  repo: 'batonai',
  number: 42,
  nativeRef: 'PR_kwDO1',
  htmlUrl: 'https://github.com/chovy-ai/batonai/pull/42',
  title: 'Port PR review UI',
  body: 'Details',
  author: { login: 'alice', avatarUrl: 'https://a', htmlUrl: 'https://u' },
  status: 'open',
  isDraft: false,
  baseBranch: 'main',
  headBranch: 'feat/pr-ui',
  headSha: 'abc123',
  additions: 120,
  deletions: 15,
  changedFiles: 4,
  mergeability: 'mergeable',
  mergeStateStatus: 'clean',
  autoMergeMethod: '',
  checksStatus: 'passed',
  reviewStatus: 'approved',
  unresolvedThreadCount: 1,
  commentCount: 2,
  labels: [{ name: 'feature', color: '0e8a16', description: 'New feature' }],
  assignees: [{ login: 'bob', avatarUrl: '', htmlUrl: '' }],
  requestedReviewers: [{ login: 'carol', avatarUrl: '', htmlUrl: '' }],
  createdAt: { seconds: 1700000000n, nanos: 0 },
  updatedAt: { seconds: 1700003600n, nanos: 0 },
};

it('covers every pull-request read and write RPC method', async () => {
  const prClient = {
    listGitHubPullRequests: vi.fn(async () =>
      create(ListGitHubPullRequestsDataSchema, { pullRequests: [samplePr] }),
    ),
    getGitHubPullRequest: vi.fn(async () =>
      create(GetGitHubPullRequestDataSchema, { pullRequest: samplePr }),
    ),
    listGitHubPRCommits: vi.fn(async () =>
      create(ListGitHubPRCommitsDataSchema, {
        commits: [
          {
            sha: 'abc123',
            message: 'feat: initial',
            authorName: 'Alice',
            authorLogin: 'alice',
            htmlUrl: 'https://c',
            committedAt: { seconds: 1700000100n, nanos: 0 },
          },
        ],
      }),
    ),
    listGitHubPRFiles: vi.fn(async () =>
      create(ListGitHubPRFilesDataSchema, {
        files: [
          {
            filename: 'src/a.ts',
            previousFilename: '',
            status: 'modified',
            additions: 5,
            deletions: 2,
            changes: 7,
            patch: '@@ -1,2 +1,5 @@',
          },
        ],
      }),
    ),
    getGitHubPRDiff: vi.fn(async () =>
      create(GetGitHubPRDiffDataSchema, { diff: 'diff --git a/a b/a', truncated: false }),
    ),
    listGitHubPRChecks: vi.fn(async () =>
      create(ListGitHubPRChecksDataSchema, {
        headSha: 'abc123',
        checksStatus: 'passed',
        checks: [
          {
            kind: 'check_run',
            nativeRef: 'CR_1',
            jobId: 101n,
            checkSuiteId: 202n,
            name: 'CI',
            workflowName: 'Frontend',
            status: 'completed',
            conclusion: 'success',
            detailsUrl: 'https://ci',
          },
        ],
      }),
    ),
    getGitHubCheckJobLog: vi.fn(async () =>
      create(GetGitHubCheckJobLogDataSchema, {
        jobId: 101n,
        content: 'all green',
        truncated: false,
      }),
    ),
    rerunGitHubPRChecks: vi.fn(async () => create(RerunGitHubPRChecksDataSchema, {})),
    listGitHubPRReviews: vi.fn(async () =>
      create(ListGitHubPRReviewsDataSchema, {
        reviews: [
          {
            nativeRef: 'PRR_1',
            id: 55n,
            author: { login: 'carol', avatarUrl: '', htmlUrl: '' },
            decision: 'approved',
            body: 'LGTM',
            commitSha: 'abc123',
            htmlUrl: 'https://r',
          },
        ],
      }),
    ),
    listGitHubPRThreads: vi.fn(async () =>
      create(ListGitHubPRThreadsDataSchema, {
        threads: [
          {
            nativeRef: 'PRRT_1',
            path: 'src/a.ts',
            line: 10,
            side: 'RIGHT',
            isResolved: false,
            isOutdated: false,
            comments: [
              {
                nativeRef: 'PRRC_1',
                id: 77n,
                author: { login: 'carol', avatarUrl: '', htmlUrl: '' },
                body: 'Nit',
                htmlUrl: 'https://rc',
              },
            ],
          },
        ],
      }),
    ),
    listGitHubPRComments: vi.fn(async () =>
      create(ListGitHubPRCommentsDataSchema, {
        comments: [
          {
            id: 88n,
            nativeRef: 'IC_1',
            author: { login: 'bob', avatarUrl: '', htmlUrl: '' },
            body: 'Nice work',
            htmlUrl: 'https://ic',
          },
        ],
      }),
    ),
    updateGitHubPullRequest: vi.fn(async () =>
      create(UpdateGitHubPullRequestDataSchema, {
        pullRequest: { ...samplePr, title: 'Updated title' },
      }),
    ),
    setGitHubPullRequestDraft: vi.fn(async () =>
      create(SetGitHubPullRequestDraftDataSchema, {
        pullRequest: { ...samplePr, isDraft: true },
      }),
    ),
    closeGitHubPullRequest: vi.fn(async () =>
      create(CloseGitHubPullRequestDataSchema, {
        pullRequest: { ...samplePr, status: 'closed' },
      }),
    ),
    reopenGitHubPullRequest: vi.fn(async () =>
      create(ReopenGitHubPullRequestDataSchema, {
        pullRequest: { ...samplePr, status: 'open' },
      }),
    ),
    mergeGitHubPullRequest: vi.fn(async () =>
      create(MergeGitHubPullRequestDataSchema, { merged: true, sha: 'def456', message: 'Merged' }),
    ),
    setGitHubPullRequestAutoMerge: vi.fn(async () =>
      create(SetGitHubPullRequestAutoMergeDataSchema, {
        pullRequest: { ...samplePr, autoMergeMethod: 'squash' },
      }),
    ),
    updateGitHubPullRequestBranch: vi.fn(async () =>
      create(UpdateGitHubPullRequestBranchDataSchema, {}),
    ),
    submitGitHubPRReview: vi.fn(async () =>
      create(SubmitGitHubPRReviewDataSchema, {
        review: {
          nativeRef: 'PRR_2',
          id: 56n,
          decision: 'approved',
          body: 'Ship it',
          commitSha: 'abc123',
        },
      }),
    ),
    createGitHubPRComment: vi.fn(async () =>
      create(CreateGitHubPRCommentDataSchema, {
        comment: { id: 89n, nativeRef: 'IC_2', body: 'Hello' },
      }),
    ),
    updateGitHubPRComment: vi.fn(async () =>
      create(UpdateGitHubPRCommentDataSchema, {
        comment: { id: 89n, nativeRef: 'IC_2', body: 'Edited' },
      }),
    ),
    deleteGitHubPRComment: vi.fn(async () => create(DeleteGitHubPRCommentDataSchema, {})),
    replyGitHubPRReviewThread: vi.fn(async () =>
      create(ReplyGitHubPRReviewThreadDataSchema, {
        comment: { nativeRef: 'PRRC_2', id: 78n, body: 'Fixed' },
      }),
    ),
    setGitHubPRReviewThreadResolved: vi.fn(async () =>
      create(SetGitHubPRReviewThreadResolvedDataSchema, {
        thread: {
          nativeRef: 'PRRT_1',
          path: 'src/a.ts',
          line: 10,
          side: 'RIGHT',
          isResolved: true,
          isOutdated: false,
          comments: [],
        },
      }),
    ),
    listGitHubPRViewedFiles: vi.fn(async () =>
      create(ListGitHubPRViewedFilesDataSchema, {
        files: [{ path: 'src/a.ts', viewedState: 'viewed' }],
      }),
    ),
    setGitHubPRFilesViewed: vi.fn(async () =>
      create(SetGitHubPRFilesViewedDataSchema, {
        files: [{ path: 'src/a.ts', viewedState: 'viewed' }],
      }),
    ),
  };
  const issueClient = {
    setGitHubIssueLabels: vi.fn(async () =>
      create(SetGitHubIssueLabelsDataSchema, {
        labels: [{ name: 'ready', color: '0052cc', description: '' }],
      }),
    ),
  };
  const createClient = vi.fn(async (svc: unknown) =>
    svc === GitHubIssueService ? issueClient : prClient,
  );
  const transport: IDaemonTransportService = {
    _serviceBrand: undefined,
    createClient: createClient as unknown as IDaemonTransportService['createClient'],
    issueStreamTicket: async () => 'unused',
    start: async () => {},
    resourceUrl: () => '',
    readResource: async () => new Blob(),
    upload: async () => undefined,
  };
  const service = new GithubPullRequestDataService(transport);
  try {
    expect((await service.list(repo)).pullRequests).toHaveLength(1);
    expect((await service.get(ref)).title).toBe('Port PR review UI');
    expect((await service.listCommits(ref)).commits[0]?.sha).toBe('abc123');
    expect((await service.listFiles(ref)).files[0]?.filename).toBe('src/a.ts');
    expect((await service.getDiff(ref)).diff).toContain('diff --git');
    expect((await service.listChecks(ref, 'abc123')).checks[0]?.jobId).toBe(101);
    expect((await service.getJobLog(repo, 101)).content).toBe('all green');
    await service.rerunChecks(repo, { checkSuiteId: 202, failedOnly: true });
    expect((await service.listReviews(ref)).reviews[0]?.id).toBe(55);
    expect((await service.listReviewThreads(ref)).reviewThreads[0]?.nativeRef).toBe('PRRT_1');
    expect((await service.listComments(ref)).comments[0]?.id).toBe(88);
    expect((await service.update(ref, { title: 'Updated title' })).title).toBe('Updated title');
    expect((await service.setLabels(ref, ['ready']))[0]?.name).toBe('ready');
    expect((await service.setDraft(ref, true)).isDraft).toBe(true);
    expect((await service.close(ref)).status).toBe('closed');
    expect((await service.reopen(ref)).status).toBe('open');
    expect((await service.merge(ref, { method: 'squash', deleteBranch: false })).merged).toBe(true);
    expect(
      (await service.setAutoMerge(ref, { enabled: true, method: 'squash' })).autoMergeMethod,
    ).toBe('squash');
    await service.updateBranch(ref, 'abc123');
    expect(
      (
        await service.submitReview(ref, {
          event: 'approve',
          body: 'Ship it',
          commitSha: 'abc123',
          comments: [{ path: 'src/a.ts', line: 10, side: 'RIGHT', body: 'Looks good' }],
        })
      ).id,
    ).toBe(56);
    expect((await service.createComment(ref, 'Hello')).id).toBe(89);
    expect((await service.updateComment(repo, 89, 'Edited')).body).toBe('Edited');
    await service.deleteComment(repo, 89);
    expect((await service.replyToReviewThread(ref, 'PRRT_1', 'Fixed')).id).toBe(78);
    expect((await service.setReviewThreadResolved(repo, 'PRRT_1', true)).isResolved).toBe(true);
    expect((await service.listViewedFiles(ref)).files[0]?.viewedState).toBe('viewed');
    expect((await service.setFilesViewed(ref, [{ path: 'src/a.ts', viewed: true }]))[0]?.path).toBe(
      'src/a.ts',
    );

    expect(createClient).toHaveBeenCalledWith(GitHubPullRequestService);
    expect(createClient).toHaveBeenCalledWith(GitHubIssueService);

    prClient.getGitHubPullRequest.mockResolvedValueOnce(create(GetGitHubPullRequestDataSchema, {}));
    await expect(service.get(ref)).rejects.toBeInstanceOf(GithubPullRequestDataError);
  } finally {
    service.dispose();
  }
});
