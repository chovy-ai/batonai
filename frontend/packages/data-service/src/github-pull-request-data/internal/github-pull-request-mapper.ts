import type {
  GitHubCheckRun as ProtoGitHubCheckRun,
  GitHubComment as ProtoGitHubComment,
  GitHubLabel as ProtoGitHubLabel,
  GitHubPageInfo as ProtoGitHubPageInfo,
  GitHubPRCommit as ProtoGitHubPRCommit,
  GitHubPRFile as ProtoGitHubPRFile,
  GitHubPRFileViewedState as ProtoGitHubPRFileViewedState,
  GitHubPRReview as ProtoGitHubPRReview,
  GitHubPRThread as ProtoGitHubPRThread,
  GitHubPRThreadComment as ProtoGitHubPRThreadComment,
  GitHubPullRequest as ProtoGitHubPullRequest,
  GitHubUser as ProtoGitHubUser,
} from '@batonai/proto/daemon/v1/github';
import type { Timestamp } from '@bufbuild/protobuf/wkt';
import type {
  GitHubLabel,
  GitHubPageInfo,
} from '../../github-repo-data/contract/github-repo-data.interface';
import {
  type GitHubCheckRun,
  type GitHubComment,
  type GitHubPullRequest,
  type GitHubPullRequestCommit,
  type GitHubPullRequestFile,
  type GitHubPullRequestFileViewedState,
  type GitHubReview,
  type GitHubReviewThread,
  type GitHubReviewThreadComment,
  type GitHubUser,
  GithubPullRequestDataError,
  type PullRequestChecksStatus,
  type PullRequestMergeability,
  type PullRequestReviewStatus,
  type PullRequestStatus,
} from '../contract/github-pull-request-data.interface';

export function mapGitHubPageInfo(info: ProtoGitHubPageInfo | undefined): GitHubPageInfo {
  return {
    nextPage: info?.nextPage ?? 0,
    endCursor: info?.endCursor ?? '',
    hasNextPage: info?.hasNextPage ?? false,
    totalCount: info?.totalCount ?? 0,
  };
}

export function mapGitHubLabel(label: ProtoGitHubLabel): GitHubLabel {
  return {
    name: label.name,
    color: label.color,
    description: label.description,
  };
}

export function mapTimestamp(ts: Timestamp | undefined): string | undefined {
  if (!ts) {
    return undefined;
  }
  const ms = Number(ts.seconds) * 1000 + Math.floor(ts.nanos / 1_000_000);
  if (!Number.isFinite(ms)) {
    return undefined;
  }
  return new Date(ms).toISOString();
}

export function mapGitHubUser(user: ProtoGitHubUser | undefined): GitHubUser | undefined {
  if (!user?.login) {
    return undefined;
  }
  return {
    login: user.login,
    avatarUrl: user.avatarUrl,
    htmlUrl: user.htmlUrl,
  };
}

function normalizeStatus(status: string): PullRequestStatus {
  if (status === 'merged' || status === 'closed') {
    return status;
  }
  return 'open';
}

function normalizeReviewStatus(status: string): PullRequestReviewStatus {
  if (status === 'approved' || status === 'changes_requested' || status === 'pending') {
    return status;
  }
  return 'none';
}

export function normalizeChecksStatus(status: string): PullRequestChecksStatus {
  if (
    status === 'pending' ||
    status === 'running' ||
    status === 'passed' ||
    status === 'failed' ||
    status === 'cancelled'
  ) {
    return status;
  }
  return 'none';
}

function normalizeMergeability(value: string): PullRequestMergeability {
  if (
    value === 'mergeable' ||
    value === 'conflicting' ||
    value === 'behind' ||
    value === 'blocked'
  ) {
    return value;
  }
  return 'unknown';
}

export function mapPullRequest(pr: ProtoGitHubPullRequest | undefined): GitHubPullRequest {
  if (!pr?.owner || !pr.repo || pr.number <= 0) {
    throw new GithubPullRequestDataError('invalid-response', 'Missing pull request payload');
  }
  return {
    host: pr.host || 'github.com',
    owner: pr.owner,
    repo: pr.repo,
    number: pr.number,
    nativeRef: pr.nativeRef,
    htmlUrl: pr.htmlUrl,
    title: pr.title,
    body: pr.body,
    author: mapGitHubUser(pr.author),
    status: normalizeStatus(pr.status),
    isDraft: pr.isDraft,
    baseBranch: pr.baseBranch,
    headBranch: pr.headBranch,
    headSha: pr.headSha,
    additions: pr.additions,
    deletions: pr.deletions,
    changedFiles: pr.changedFiles,
    mergeability: normalizeMergeability(pr.mergeability),
    mergeStateStatus: pr.mergeStateStatus,
    autoMergeMethod: pr.autoMergeMethod,
    checksStatus: normalizeChecksStatus(pr.checksStatus),
    reviewStatus: normalizeReviewStatus(pr.reviewStatus),
    unresolvedThreadCount: pr.unresolvedThreadCount,
    commentCount: pr.commentCount,
    labels: pr.labels.map(mapGitHubLabel),
    assignees: pr.assignees.map(mapGitHubUser).filter((u): u is GitHubUser => u !== undefined),
    requestedReviewers: pr.requestedReviewers
      .map(mapGitHubUser)
      .filter((u): u is GitHubUser => u !== undefined),
    createdAt: mapTimestamp(pr.createdAt),
    updatedAt: mapTimestamp(pr.updatedAt),
    mergedAt: mapTimestamp(pr.mergedAt),
    closedAt: mapTimestamp(pr.closedAt),
  };
}

export function mapPullRequestCommit(commit: ProtoGitHubPRCommit): GitHubPullRequestCommit {
  return {
    sha: commit.sha,
    message: commit.message,
    authorName: commit.authorName,
    authorLogin: commit.authorLogin,
    htmlUrl: commit.htmlUrl,
    committedAt: mapTimestamp(commit.committedAt),
  };
}

export function mapPullRequestFile(file: ProtoGitHubPRFile): GitHubPullRequestFile {
  return {
    filename: file.filename,
    previousFilename: file.previousFilename,
    status: file.status,
    additions: file.additions,
    deletions: file.deletions,
    changes: file.changes,
    patch: file.patch,
  };
}

export function mapCheckRun(check: ProtoGitHubCheckRun): GitHubCheckRun {
  return {
    kind: check.kind,
    nativeRef: check.nativeRef,
    jobId: Number(check.jobId),
    checkSuiteId: Number(check.checkSuiteId),
    workflowRunId: Number(check.workflowRunId) || undefined,
    name: check.name,
    workflowName: check.workflowName,
    status: check.status,
    conclusion: check.conclusion,
    detailsUrl: check.detailsUrl,
    description: check.description || undefined,
    isRequired: check.isRequired || undefined,
    startedAt: mapTimestamp(check.startedAt),
    completedAt: mapTimestamp(check.completedAt),
  };
}

export function mapReview(review: ProtoGitHubPRReview | undefined): GitHubReview {
  if (!review) {
    throw new GithubPullRequestDataError('invalid-response', 'Missing review payload');
  }
  return {
    nativeRef: review.nativeRef,
    id: Number(review.id),
    author: mapGitHubUser(review.author),
    decision: review.decision,
    body: review.body,
    commitSha: review.commitSha,
    htmlUrl: review.htmlUrl,
    submittedAt: mapTimestamp(review.submittedAt),
  };
}

export function mapReviewThreadComment(
  comment: ProtoGitHubPRThreadComment | undefined,
): GitHubReviewThreadComment {
  if (!comment) {
    throw new GithubPullRequestDataError(
      'invalid-response',
      'Missing review thread comment payload',
    );
  }
  return {
    nativeRef: comment.nativeRef,
    id: Number(comment.id),
    author: mapGitHubUser(comment.author),
    body: comment.body,
    htmlUrl: comment.htmlUrl,
    createdAt: mapTimestamp(comment.createdAt),
    updatedAt: mapTimestamp(comment.updatedAt),
  };
}

export function mapReviewThread(thread: ProtoGitHubPRThread | undefined): GitHubReviewThread {
  if (!thread) {
    throw new GithubPullRequestDataError('invalid-response', 'Missing review thread payload');
  }
  return {
    nativeRef: thread.nativeRef,
    path: thread.path,
    line: thread.line,
    side: thread.side,
    originalLine: thread.originalLine || undefined,
    startLine: thread.startLine || undefined,
    startSide: thread.startSide || undefined,
    diffHunk: thread.diffHunk || undefined,
    commitId: thread.commitId || undefined,
    isResolved: thread.isResolved,
    isOutdated: thread.isOutdated,
    comments: thread.comments.map(mapReviewThreadComment),
  };
}

export function mapFileViewedState(
  state: ProtoGitHubPRFileViewedState,
): GitHubPullRequestFileViewedState {
  const viewedState =
    state.viewedState === 'viewed' || state.viewedState === 'dismissed'
      ? state.viewedState
      : 'unviewed';
  return {
    path: state.path,
    viewedState,
  };
}

export function mapComment(comment: ProtoGitHubComment | undefined): GitHubComment {
  if (!comment) {
    throw new GithubPullRequestDataError('invalid-response', 'Missing comment payload');
  }
  return {
    id: Number(comment.id),
    nativeRef: comment.nativeRef,
    author: mapGitHubUser(comment.author),
    body: comment.body,
    htmlUrl: comment.htmlUrl,
    createdAt: mapTimestamp(comment.createdAt),
    updatedAt: mapTimestamp(comment.updatedAt),
  };
}
