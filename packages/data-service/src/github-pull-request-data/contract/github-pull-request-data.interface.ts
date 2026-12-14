import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  GitHubLabel,
  GitHubPageInfo,
  GitHubPageInput,
  GitHubRepoRef,
} from '../../github-repo-data/contract/github-repo-data.interface';

export interface PullRequestRef {
  readonly repo: GitHubRepoRef;
  readonly number: number;
}

export interface GitHubUser {
  readonly login: string;
  readonly avatarUrl: string;
  readonly htmlUrl: string;
}

export type PullRequestStatus = 'open' | 'closed' | 'merged';
export type PullRequestReviewStatus = 'none' | 'pending' | 'approved' | 'changes_requested';
export type PullRequestChecksStatus =
  | 'none'
  | 'pending'
  | 'running'
  | 'passed'
  | 'failed'
  | 'cancelled';
export type PullRequestMergeability =
  | 'mergeable'
  | 'conflicting'
  | 'behind'
  | 'blocked'
  | 'unknown';
export type PullRequestMergeMethod = 'merge' | 'squash' | 'rebase';
export type PullRequestReviewEvent = 'approve' | 'request_changes' | 'comment';

export interface GitHubPullRequest {
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
  readonly number: number;
  readonly nativeRef: string;
  readonly htmlUrl: string;
  readonly title: string;
  readonly body: string;
  readonly author?: GitHubUser;
  readonly status: PullRequestStatus;
  readonly isDraft: boolean;
  readonly baseBranch: string;
  readonly headBranch: string;
  readonly headSha: string;
  readonly additions: number;
  readonly deletions: number;
  readonly changedFiles: number;
  readonly mergeability: PullRequestMergeability;
  readonly mergeStateStatus: string;
  readonly autoMergeMethod: string;
  readonly checksStatus: PullRequestChecksStatus;
  readonly reviewStatus: PullRequestReviewStatus;
  readonly unresolvedThreadCount: number;
  readonly commentCount: number;
  readonly labels: readonly GitHubLabel[];
  readonly assignees: readonly GitHubUser[];
  readonly requestedReviewers: readonly GitHubUser[];
  readonly createdAt?: string;
  readonly updatedAt?: string;
  readonly mergedAt?: string;
  readonly closedAt?: string;
}

export interface GitHubPullRequestPage {
  readonly pullRequests: readonly GitHubPullRequest[];
  readonly pageInfo: GitHubPageInfo;
}

export interface GitHubPullRequestCommit {
  readonly sha: string;
  readonly message: string;
  readonly authorName: string;
  readonly authorLogin: string;
  readonly htmlUrl: string;
  readonly committedAt?: string;
}

export interface GitHubPullRequestCommitPage {
  readonly commits: readonly GitHubPullRequestCommit[];
  readonly pageInfo: GitHubPageInfo;
}

export interface GitHubPullRequestFile {
  readonly filename: string;
  readonly previousFilename: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly changes: number;
  readonly patch: string;
}

export interface GitHubPullRequestFilePage {
  readonly files: readonly GitHubPullRequestFile[];
  readonly pageInfo: GitHubPageInfo;
}

export interface GitHubPullRequestDiff {
  readonly diff: string;
  readonly truncated: boolean;
}

export interface GitHubCheckRun {
  readonly kind: string;
  readonly nativeRef: string;
  readonly jobId: number;
  readonly checkSuiteId: number;
  readonly workflowRunId?: number;
  readonly name: string;
  readonly workflowName: string;
  readonly status: string;
  readonly conclusion: string;
  readonly detailsUrl: string;
  readonly description?: string;
  readonly isRequired?: boolean;
  readonly startedAt?: string;
  readonly completedAt?: string;
}

export interface GitHubPullRequestChecks {
  readonly headSha: string;
  readonly checksStatus: PullRequestChecksStatus;
  readonly checks: readonly GitHubCheckRun[];
}

export interface GitHubCheckJobLog {
  readonly jobId: number;
  readonly content: string;
  readonly truncated: boolean;
}

export interface GitHubReview {
  readonly nativeRef: string;
  readonly id: number;
  readonly author?: GitHubUser;
  readonly decision: string;
  readonly body: string;
  readonly commitSha: string;
  readonly htmlUrl: string;
  readonly submittedAt?: string;
}

export interface GitHubReviewPage {
  readonly reviews: readonly GitHubReview[];
  readonly pageInfo: GitHubPageInfo;
}

export interface GitHubReviewThreadComment {
  readonly nativeRef: string;
  readonly id: number;
  readonly author?: GitHubUser;
  readonly body: string;
  readonly htmlUrl: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

export interface GitHubReviewThread {
  readonly nativeRef: string;
  readonly path: string;
  readonly line: number;
  readonly side: string;
  readonly originalLine?: number;
  readonly startLine?: number;
  readonly startSide?: string;
  readonly diffHunk?: string;
  readonly commitId?: string;
  readonly isResolved: boolean;
  readonly isOutdated: boolean;
  readonly comments: readonly GitHubReviewThreadComment[];
}

export interface GitHubReviewThreadPage {
  readonly reviewThreads: readonly GitHubReviewThread[];
  readonly pageInfo: GitHubPageInfo;
}

export interface GitHubComment {
  readonly id: number;
  readonly nativeRef: string;
  readonly author?: GitHubUser;
  readonly body: string;
  readonly htmlUrl: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

export interface GitHubCommentPage {
  readonly comments: readonly GitHubComment[];
  readonly pageInfo: GitHubPageInfo;
}

export interface GitHubPendingComment {
  readonly path: string;
  readonly line: number;
  readonly side: 'LEFT' | 'RIGHT';
  readonly body: string;
  readonly startLine?: number;
  readonly startSide?: 'LEFT' | 'RIGHT';
}

export interface GitHubPullRequestFileViewedState {
  readonly path: string;
  readonly viewedState: 'viewed' | 'unviewed' | 'dismissed';
}

export interface GitHubPullRequestFileViewedUpdate {
  readonly path: string;
  readonly viewed: boolean;
}

export interface GitHubPullRequestViewedFilesPage {
  readonly files: readonly GitHubPullRequestFileViewedState[];
  readonly pageInfo: GitHubPageInfo;
}

export interface GitHubMergeResult {
  readonly merged: boolean;
  readonly sha: string;
  readonly message: string;
}

export interface ListGitHubPullRequestsInput {
  readonly status?: 'open' | 'closed' | 'all';
  readonly sort?: 'created' | 'updated' | 'popularity' | 'long-running';
  readonly direction?: 'asc' | 'desc';
  readonly page?: GitHubPageInput;
  readonly includeStats?: boolean;
  readonly cursor?: string;
}

export interface UpdateGitHubPullRequestInput {
  readonly title?: string;
  readonly body?: string;
  readonly baseBranch?: string;
}

export interface MergeGitHubPullRequestInput {
  readonly method: PullRequestMergeMethod;
  readonly commitTitle?: string;
  readonly commitMessage?: string;
  readonly expectedHeadSha?: string;
  readonly deleteBranch?: boolean;
}

export interface SetGitHubAutoMergeInput {
  readonly enabled: boolean;
  readonly method?: PullRequestMergeMethod;
  readonly commitTitle?: string;
  readonly commitMessage?: string;
}

export interface SubmitGitHubReviewInput {
  readonly event: PullRequestReviewEvent;
  readonly body?: string;
  readonly commitSha?: string;
  readonly comments?: readonly GitHubPendingComment[];
}

export interface RerunGitHubChecksInput {
  readonly workflowRunId?: number;
  readonly checkSuiteId?: number;
  readonly failedOnly?: boolean;
}

export class GithubPullRequestDataError extends Error {
  constructor(
    readonly code: 'invalid-response',
    message: string,
  ) {
    super(message);
    this.name = 'GithubPullRequestDataError';
  }
}

/**
 * Reads and mutates GitHub pull requests, checks, reviews, review threads, comments, and labels through daemon RPCs.
 * Calls are stateless and use the active local gh account; transport failures propagate unchanged and malformed payloads reject with GithubPullRequestDataError.
 */
export interface IGithubPullRequestDataService extends BrandedService {
  list(
    repo: GitHubRepoRef,
    input?: ListGitHubPullRequestsInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestPage>;
  get(ref: PullRequestRef, signal?: AbortSignal): Promise<GitHubPullRequest>;
  listCommits(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestCommitPage>;
  listFiles(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestFilePage>;
  getDiff(
    ref: PullRequestRef,
    maxBytes?: number,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestDiff>;
  listChecks(
    ref: PullRequestRef,
    headSha?: string,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestChecks>;
  getJobLog(
    repo: GitHubRepoRef,
    jobId: number,
    maxBytes?: number,
    signal?: AbortSignal,
  ): Promise<GitHubCheckJobLog>;
  rerunChecks(
    repo: GitHubRepoRef,
    input: RerunGitHubChecksInput,
    signal?: AbortSignal,
  ): Promise<void>;
  listReviews(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubReviewPage>;
  listReviewThreads(
    ref: PullRequestRef,
    cursor?: string,
    limit?: number,
    signal?: AbortSignal,
  ): Promise<GitHubReviewThreadPage>;
  listComments(
    ref: PullRequestRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubCommentPage>;
  update(
    ref: PullRequestRef,
    input: UpdateGitHubPullRequestInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequest>;
  setLabels(
    ref: PullRequestRef,
    labels: readonly string[],
    signal?: AbortSignal,
  ): Promise<readonly GitHubLabel[]>;
  setDraft(ref: PullRequestRef, draft: boolean, signal?: AbortSignal): Promise<GitHubPullRequest>;
  close(ref: PullRequestRef, signal?: AbortSignal): Promise<GitHubPullRequest>;
  reopen(ref: PullRequestRef, signal?: AbortSignal): Promise<GitHubPullRequest>;
  merge(
    ref: PullRequestRef,
    input: MergeGitHubPullRequestInput,
    signal?: AbortSignal,
  ): Promise<GitHubMergeResult>;
  setAutoMerge(
    ref: PullRequestRef,
    input: SetGitHubAutoMergeInput,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequest>;
  updateBranch(ref: PullRequestRef, expectedHeadSha?: string, signal?: AbortSignal): Promise<void>;
  submitReview(
    ref: PullRequestRef,
    input: SubmitGitHubReviewInput,
    signal?: AbortSignal,
  ): Promise<GitHubReview>;
  createComment(ref: PullRequestRef, body: string, signal?: AbortSignal): Promise<GitHubComment>;
  updateComment(
    repo: GitHubRepoRef,
    commentId: number,
    body: string,
    signal?: AbortSignal,
  ): Promise<GitHubComment>;
  deleteComment(repo: GitHubRepoRef, commentId: number, signal?: AbortSignal): Promise<void>;
  replyToReviewThread(
    ref: PullRequestRef,
    threadNativeRef: string,
    body: string,
    signal?: AbortSignal,
  ): Promise<GitHubReviewThreadComment>;
  setReviewThreadResolved(
    repo: GitHubRepoRef,
    threadNativeRef: string,
    resolved: boolean,
    signal?: AbortSignal,
  ): Promise<GitHubReviewThread>;
  listViewedFiles(
    ref: PullRequestRef,
    cursor?: string,
    limit?: number,
    signal?: AbortSignal,
  ): Promise<GitHubPullRequestViewedFilesPage>;
  setFilesViewed(
    ref: PullRequestRef,
    updates: readonly GitHubPullRequestFileViewedUpdate[],
    signal?: AbortSignal,
  ): Promise<readonly GitHubPullRequestFileViewedState[]>;
}

export const IGithubPullRequestDataService = createServiceId<IGithubPullRequestDataService>()(
  'githubPullRequestDataService',
);
