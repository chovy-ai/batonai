import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { GitHubIssueService, GitHubPullRequestService } from '@batonai/proto/daemon/v1/github';
import type {
  GitHubLabel,
  GitHubPageInput,
  GitHubRepoRef,
} from '../../github-repo-data/contract/github-repo-data.interface';
import {
  type GitHubCheckJobLog,
  type GitHubComment,
  type GitHubCommentPage,
  type GitHubMergeResult,
  type GitHubPullRequest,
  type GitHubPullRequestChecks,
  type GitHubPullRequestCommitPage,
  type GitHubPullRequestDiff,
  type GitHubPullRequestFilePage,
  type GitHubPullRequestFileViewedState,
  type GitHubPullRequestFileViewedUpdate,
  type GitHubPullRequestPage,
  type GitHubPullRequestViewedFilesPage,
  type GitHubReview,
  type GitHubReviewPage,
  type GitHubReviewThread,
  type GitHubReviewThreadComment,
  type GitHubReviewThreadPage,
  GithubPullRequestDataError,
  type IGithubPullRequestDataService,
  type ListGitHubPullRequestsInput,
  type MergeGitHubPullRequestInput,
  type PullRequestRef,
  type RerunGitHubChecksInput,
  type SetGitHubAutoMergeInput,
  type SubmitGitHubReviewInput,
  type UpdateGitHubPullRequestInput,
} from '../contract/github-pull-request-data.interface';
import {
  mapCheckRun,
  mapComment,
  mapFileViewedState,
  mapGitHubLabel,
  mapGitHubPageInfo,
  mapPullRequest,
  mapPullRequestCommit,
  mapPullRequestFile,
  mapReview,
  mapReviewThread,
  mapReviewThreadComment,
  normalizeChecksStatus,
} from './github-pull-request-mapper';

const REQUEST_TIMEOUT_MS = 20_000;
const DIFF_TIMEOUT_MS = 30_000;

function toPageInput(page?: GitHubPageInput): { page: number; perPage: number } | undefined {
  if (!page) {
    return undefined;
  }
  return { page: page.page ?? 1, perPage: page.perPage ?? 100 };
}

export class GithubPullRequestDataService
  extends Disposable
  implements IGithubPullRequestDataService
{
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async list(
    repo: GitHubRepoRef,
    input?: ListGitHubPullRequestsInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestPage> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPullRequests(
      {
        repo,
        accountLogin: '',
        status: input?.status ?? 'open',
        sort: input?.sort ?? 'updated',
        direction: input?.direction ?? 'desc',
        page: toPageInput(input?.page),
        includeStats: input?.includeStats ?? false,
        cursor: input?.cursor ?? '',
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing pull request list payload');
    }
    return {
      pullRequests: data.pullRequests.map(mapPullRequest),
      pageInfo: mapGitHubPageInfo(data.pageInfo),
    };
  }

  async get(ref: PullRequestRef, signal?: AbortSignal): Promise<GitHubPullRequest> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.getGitHubPullRequest(
      { repo: ref.repo, accountLogin: '', number: ref.number },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapPullRequest(data?.pullRequest);
  }

  async listCommits(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestCommitPage> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPRCommits(
      { repo: ref.repo, accountLogin: '', number: ref.number, page: toPageInput(page) },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing commits payload');
    }
    return {
      commits: data.commits.map(mapPullRequestCommit),
      pageInfo: mapGitHubPageInfo(data.pageInfo),
    };
  }

  async listFiles(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestFilePage> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPRFiles(
      { repo: ref.repo, accountLogin: '', number: ref.number, page: toPageInput(page) },
      { signal, timeoutMs: DIFF_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing files payload');
    }
    return {
      files: data.files.map(mapPullRequestFile),
      pageInfo: mapGitHubPageInfo(data.pageInfo),
    };
  }

  async getDiff(
    ref: PullRequestRef,
    maxBytes?: number,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestDiff> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.getGitHubPRDiff(
      { repo: ref.repo, accountLogin: '', number: ref.number, maxBytes: maxBytes ?? 0 },
      { signal, timeoutMs: DIFF_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing diff payload');
    }
    return { diff: data.diff, truncated: data.truncated };
  }

  async listChecks(
    ref: PullRequestRef,
    headSha?: string,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestChecks> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPRChecks(
      { repo: ref.repo, accountLogin: '', number: ref.number, headSha: headSha ?? '' },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing checks payload');
    }
    return {
      headSha: data.headSha,
      checksStatus: normalizeChecksStatus(data.checksStatus),
      checks: data.checks.map(mapCheckRun),
    };
  }

  async getJobLog(
    repo: GitHubRepoRef,
    jobId: number,
    maxBytes?: number,
    signal?: AbortSignal,
  ): Promise<GitHubCheckJobLog> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.getGitHubCheckJobLog(
      {
        repo,
        accountLogin: '',
        jobId: BigInt(Math.trunc(jobId)),
        maxBytes: maxBytes ?? 0,
      },
      { signal, timeoutMs: DIFF_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing job log payload');
    }
    return {
      jobId: Number(data.jobId),
      content: data.content,
      truncated: data.truncated,
    };
  }

  async rerunChecks(
    repo: GitHubRepoRef,
    input: RerunGitHubChecksInput,
    signal?: AbortSignal,
  ): Promise<void> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    await client.rerunGitHubPRChecks(
      {
        repo,
        accountLogin: '',
        workflowRunId: BigInt(Math.trunc(input.workflowRunId ?? 0)),
        checkSuiteId: BigInt(Math.trunc(input.checkSuiteId ?? 0)),
        failedOnly: input.failedOnly ?? false,
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
  }

  async listReviews(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubReviewPage> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPRReviews(
      { repo: ref.repo, accountLogin: '', number: ref.number, page: toPageInput(page) },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing reviews payload');
    }
    return {
      reviews: data.reviews.map(mapReview),
      pageInfo: mapGitHubPageInfo(data.pageInfo),
    };
  }

  async listReviewThreads(
    ref: PullRequestRef,
    cursor?: string,
    limit?: number,
    signal?: AbortSignal,
  ): Promise<GitHubReviewThreadPage> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPRThreads(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        cursor: cursor ?? '',
        limit: limit ?? 50,
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing review threads payload');
    }
    return {
      reviewThreads: data.threads.map(mapReviewThread),
      pageInfo: mapGitHubPageInfo(data.pageInfo),
    };
  }

  async listComments(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubCommentPage> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPRComments(
      { repo: ref.repo, accountLogin: '', number: ref.number, page: toPageInput(page) },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing comments payload');
    }
    return {
      comments: data.comments.map(mapComment),
      pageInfo: mapGitHubPageInfo(data.pageInfo),
    };
  }

  async update(
    ref: PullRequestRef,
    input: UpdateGitHubPullRequestInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequest> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.updateGitHubPullRequest(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        title: input.title,
        body: input.body,
        baseBranch: input.baseBranch,
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapPullRequest(data?.pullRequest);
  }

  async setLabels(
    ref: PullRequestRef,
    labels: readonly string[],
    signal?: AbortSignal,
  ): Promise<readonly GitHubLabel[]> {
    const client = await this.transport.createClient(GitHubIssueService);
    const data = await client.setGitHubIssueLabels(
      { repo: ref.repo, accountLogin: '', number: ref.number, labels: [...labels] },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing labels update payload');
    }
    return data.labels.map(mapGitHubLabel);
  }

  async setDraft(
    ref: PullRequestRef,
    draft: boolean,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequest> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.setGitHubPullRequestDraft(
      { repo: ref.repo, accountLogin: '', number: ref.number, draft },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapPullRequest(data?.pullRequest);
  }

  async close(ref: PullRequestRef, signal?: AbortSignal): Promise<GitHubPullRequest> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.closeGitHubPullRequest(
      { repo: ref.repo, accountLogin: '', number: ref.number },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapPullRequest(data?.pullRequest);
  }

  async reopen(ref: PullRequestRef, signal?: AbortSignal): Promise<GitHubPullRequest> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.reopenGitHubPullRequest(
      { repo: ref.repo, accountLogin: '', number: ref.number },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapPullRequest(data?.pullRequest);
  }

  async merge(
    ref: PullRequestRef,
    input: MergeGitHubPullRequestInput,
    signal?: AbortSignal,
  ): Promise<GitHubMergeResult> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.mergeGitHubPullRequest(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        method: input.method,
        commitTitle: input.commitTitle ?? '',
        commitMessage: input.commitMessage ?? '',
        expectedHeadSha: input.expectedHeadSha ?? '',
        deleteBranch: input.deleteBranch ?? false,
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing merge response payload');
    }
    return { merged: data.merged, sha: data.sha, message: data.message };
  }

  async setAutoMerge(
    ref: PullRequestRef,
    input: SetGitHubAutoMergeInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequest> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.setGitHubPullRequestAutoMerge(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        enabled: input.enabled,
        method: input.method ?? '',
        commitTitle: input.commitTitle ?? '',
        commitMessage: input.commitMessage ?? '',
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapPullRequest(data?.pullRequest);
  }

  async updateBranch(
    ref: PullRequestRef,
    expectedHeadSha?: string,
    signal?: AbortSignal,
  ): Promise<void> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    await client.updateGitHubPullRequestBranch(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        expectedHeadSha: expectedHeadSha ?? '',
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
  }

  async submitReview(
    ref: PullRequestRef,
    input: SubmitGitHubReviewInput,
    signal?: AbortSignal,
  ): Promise<GitHubReview> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.submitGitHubPRReview(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        event: input.event,
        body: input.body ?? '',
        commitSha: input.commitSha ?? '',
        comments: (input.comments ?? []).map((comment) => ({
          path: comment.path,
          line: comment.line,
          side: comment.side,
          body: comment.body,
          startLine: comment.startLine ?? 0,
          startSide: comment.startSide ?? '',
        })),
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapReview(data?.review);
  }

  async createComment(
    ref: PullRequestRef,
    body: string,
    signal?: AbortSignal,
  ): Promise<GitHubComment> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.createGitHubPRComment(
      { repo: ref.repo, accountLogin: '', number: ref.number, body },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapComment(data?.comment);
  }

  async updateComment(
    repo: GitHubRepoRef,
    commentId: number,
    body: string,
    signal?: AbortSignal,
  ): Promise<GitHubComment> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.updateGitHubPRComment(
      { repo, accountLogin: '', commentId: BigInt(Math.trunc(commentId)), body },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapComment(data?.comment);
  }

  async deleteComment(repo: GitHubRepoRef, commentId: number, signal?: AbortSignal): Promise<void> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    await client.deleteGitHubPRComment(
      { repo, accountLogin: '', commentId: BigInt(Math.trunc(commentId)) },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
  }

  async replyToReviewThread(
    ref: PullRequestRef,
    threadNativeRef: string,
    body: string,
    signal?: AbortSignal,
  ): Promise<GitHubReviewThreadComment> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.replyGitHubPRReviewThread(
      { repo: ref.repo, accountLogin: '', number: ref.number, threadNativeRef, body },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapReviewThreadComment(data?.comment);
  }

  async setReviewThreadResolved(
    repo: GitHubRepoRef,
    threadNativeRef: string,
    resolved: boolean,
    signal?: AbortSignal,
  ): Promise<GitHubReviewThread> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.setGitHubPRReviewThreadResolved(
      { repo, accountLogin: '', threadNativeRef, resolved },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    return mapReviewThread(data?.thread);
  }

  async listViewedFiles(
    ref: PullRequestRef,
    cursor?: string,
    limit?: number,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestViewedFilesPage> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.listGitHubPRViewedFiles(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        cursor: cursor ?? '',
        limit: limit ?? 100,
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError('invalid-response', 'Missing viewed files payload');
    }
    return {
      files: data.files.map(mapFileViewedState),
      pageInfo: mapGitHubPageInfo(data.pageInfo),
    };
  }

  async setFilesViewed(
    ref: PullRequestRef,
    updates: readonly GitHubPullRequestFileViewedUpdate[],
    signal?: AbortSignal,
  ): Promise<readonly GitHubPullRequestFileViewedState[]> {
    const client = await this.transport.createClient(GitHubPullRequestService);
    const data = await client.setGitHubPRFilesViewed(
      {
        repo: ref.repo,
        accountLogin: '',
        number: ref.number,
        updates: updates.map((u) => ({ path: u.path, viewed: u.viewed })),
      },
      { signal, timeoutMs: REQUEST_TIMEOUT_MS },
    );
    if (!data) {
      throw new GithubPullRequestDataError(
        'invalid-response',
        'Missing viewed files update payload',
      );
    }
    return data.files.map(mapFileViewedState);
  }
}
