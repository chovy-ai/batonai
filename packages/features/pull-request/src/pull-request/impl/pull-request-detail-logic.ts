import type {
  GitHubCheckRun,
  GitHubComment,
  GitHubPullRequest,
  GitHubPullRequestCommit,
  GitHubReview,
  GitHubReviewThread,
  PullRequestChecksStatus,
  PullRequestCommentFilter,
} from '@batonai/data-service';
import type {
  PullRequestChecksSummary,
  PullRequestConversationItem,
  PullRequestMergeActionState,
  PullRequestTimelineItem,
} from '../pull-request.interface';

function ts(value: string | undefined): number {
  if (!value) {
    return 0;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapCommentsToConversation(
  comments: readonly GitHubComment[],
  filter: PullRequestCommentFilter,
): PullRequestConversationItem[] {
  if (filter !== 'all' && filter !== 'comments') {
    return [];
  }
  return comments.map((comment) => ({
    kind: 'comment',
    id: `comment:${comment.id}`,
    timestamp: comment.createdAt ?? '',
    comment,
  }));
}

function mapThreadsToConversation(
  reviewThreads: readonly GitHubReviewThread[],
  filter: PullRequestCommentFilter,
): PullRequestConversationItem[] {
  if (filter === 'comments') {
    return [];
  }
  return reviewThreads
    .filter((thread) => filter !== 'unresolved' || !thread.isResolved)
    .map((reviewThread) => ({
      kind: 'review_thread',
      id: `thread:${reviewThread.nativeRef}`,
      timestamp: reviewThread.comments[0]?.createdAt ?? '',
      reviewThread,
    }));
}

function mapReviewsToConversation(
  reviews: readonly GitHubReview[],
  filter: PullRequestCommentFilter,
): PullRequestConversationItem[] {
  if (filter !== 'all' && filter !== 'reviews') {
    return [];
  }
  return reviews
    .filter((review) => review.body.trim().length > 0 || review.decision !== 'commented')
    .map((review) => ({
      kind: 'review',
      id: `review:${review.id}`,
      timestamp: review.submittedAt ?? '',
      review,
    }));
}

export function buildConversationItems(
  comments: readonly GitHubComment[],
  reviewThreads: readonly GitHubReviewThread[],
  reviews: readonly GitHubReview[],
  filter: PullRequestCommentFilter,
): PullRequestConversationItem[] {
  return [
    ...mapCommentsToConversation(comments, filter),
    ...mapThreadsToConversation(reviewThreads, filter),
    ...mapReviewsToConversation(reviews, filter),
  ].sort((a, b) => ts(a.timestamp) - ts(b.timestamp));
}

type RawTimelineEntry =
  | Exclude<PullRequestTimelineItem, { readonly kind: 'comment_group' }>
  | {
      readonly kind: 'comment';
      readonly id: string;
      readonly timestamp: string;
      readonly comment: GitHubComment;
    };

export function buildTimelineItems(
  pr: GitHubPullRequest | undefined,
  commits: readonly GitHubPullRequestCommit[],
  comments: readonly GitHubComment[],
  reviews: readonly GitHubReview[],
): PullRequestTimelineItem[] {
  if (!pr) {
    return [];
  }
  const raw: RawTimelineEntry[] = [];
  if (pr.createdAt) {
    raw.push({
      kind: 'opened',
      id: `opened:${pr.number}`,
      timestamp: pr.createdAt,
      authorLogin: pr.author?.login ?? '',
      authorAvatarUrl: pr.author?.avatarUrl,
    });
  }
  for (const commit of commits) {
    raw.push({
      kind: 'commit',
      id: `commit:${commit.sha}`,
      timestamp: commit.committedAt ?? '',
      commit,
    });
  }
  for (const comment of comments) {
    raw.push({
      kind: 'comment',
      id: `comment:${comment.id}`,
      timestamp: comment.createdAt ?? '',
      comment,
    });
  }
  for (const review of reviews) {
    raw.push({
      kind: 'review',
      id: `review:${review.id}`,
      timestamp: review.submittedAt ?? '',
      review,
    });
  }
  if (pr.mergedAt) {
    raw.push({ kind: 'merged', id: `merged:${pr.number}`, timestamp: pr.mergedAt });
  } else if (pr.closedAt) {
    raw.push({ kind: 'closed', id: `closed:${pr.number}`, timestamp: pr.closedAt });
  }

  raw.sort((a, b) => ts(a.timestamp) - ts(b.timestamp));

  const grouped: PullRequestTimelineItem[] = [];
  let commentRun: GitHubComment[] = [];

  const flushComments = () => {
    if (commentRun.length === 0) {
      return;
    }
    const first = commentRun[0];
    grouped.push({
      kind: 'comment_group',
      id: `comment-group:${first?.id ?? grouped.length}`,
      timestamp: first?.createdAt ?? '',
      comments: commentRun,
    });
    commentRun = [];
  };

  for (const entry of raw) {
    if (entry.kind === 'comment') {
      commentRun.push(entry.comment);
    } else {
      flushComments();
      grouped.push(entry);
    }
  }
  flushComments();
  return grouped;
}

export function classifyCheckOutcome(
  check: GitHubCheckRun,
): 'passed' | 'failed' | 'running' | 'pending' | 'cancelled' {
  const status = check.status.toLowerCase();
  const conclusion = check.conclusion.toLowerCase();
  if (status === 'in_progress' || status === 'running') {
    return 'running';
  }
  if (
    status === 'queued' ||
    status === 'pending' ||
    status === 'waiting' ||
    status === 'requested'
  ) {
    return 'pending';
  }
  if (conclusion === 'cancelled' || conclusion === 'stale') {
    return 'cancelled';
  }
  if (
    conclusion === 'failure' ||
    conclusion === 'timed_out' ||
    conclusion === 'action_required' ||
    conclusion === 'startup_failure' ||
    conclusion === 'error'
  ) {
    return 'failed';
  }
  return 'passed';
}

export function summarizeChecks(
  checksStatus: PullRequestChecksStatus,
  checks: readonly GitHubCheckRun[],
): PullRequestChecksSummary {
  let passed = 0;
  let failed = 0;
  let running = 0;
  let pending = 0;
  let cancelled = 0;
  for (const check of checks) {
    const outcome = classifyCheckOutcome(check);
    if (outcome === 'passed') {
      passed += 1;
    } else if (outcome === 'failed') {
      failed += 1;
    } else if (outcome === 'running') {
      running += 1;
    } else if (outcome === 'pending') {
      pending += 1;
    } else {
      cancelled += 1;
    }
  }
  return {
    status: checksStatus,
    total: checks.length,
    passed,
    failed,
    running,
    pending,
    cancelled,
  };
}

export function deriveMergeActionState(
  pr: GitHubPullRequest | undefined,
): PullRequestMergeActionState {
  if (!pr) {
    return { canMerge: false, defaultMethod: 'squash' };
  }
  const defaultMethod =
    pr.autoMergeMethod === 'merge' || pr.autoMergeMethod === 'rebase'
      ? pr.autoMergeMethod
      : 'squash';
  if (pr.status !== 'open') {
    return { canMerge: false, defaultMethod, reason: 'closed' };
  }
  if (pr.isDraft) {
    return { canMerge: false, defaultMethod, reason: 'draft' };
  }
  if (pr.mergeability === 'conflicting') {
    return { canMerge: false, defaultMethod, reason: 'conflicting' };
  }
  if (pr.mergeability === 'blocked') {
    return { canMerge: false, defaultMethod, reason: 'blocked' };
  }
  return { canMerge: true, defaultMethod };
}
