import type {
  GitHubCheckRun,
  GitHubComment,
  GitHubPullRequest,
  GitHubPullRequestCommit,
  GitHubRepo,
  GitHubReview,
  GitHubReviewThread,
  PullRequestChecksStatus,
  PullRequestCommentFilter,
} from '@batonai/data-service';
import type {
  PullRequestBaseFreshness,
  PullRequestChecksSummary,
  PullRequestConversationItem,
  PullRequestMergeActionState,
  PullRequestPrimaryControl,
  PullRequestTimelineItem,
  PullRequestViewerReviewState,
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

export type DetailedCheckStatus =
  | 'pending'
  | 'action-required'
  | 'success'
  | 'failure'
  | 'cancelled'
  | 'skipped'
  | 'neutral';

export function classifyCheckStatus(check: GitHubCheckRun): DetailedCheckStatus {
  const status = check.status.toLowerCase();
  const conclusion = check.conclusion.toLowerCase();
  if (
    status === 'in_progress' ||
    status === 'running' ||
    status === 'queued' ||
    status === 'pending' ||
    status === 'waiting' ||
    status === 'requested'
  ) {
    return 'pending';
  }
  if (conclusion === 'action_required') {
    return 'action-required';
  }
  if (conclusion === 'cancelled' || conclusion === 'stale') {
    return 'cancelled';
  }
  if (conclusion === 'skipped') {
    return 'skipped';
  }
  if (conclusion === 'neutral') {
    return 'neutral';
  }
  if (
    conclusion === 'failure' ||
    conclusion === 'timed_out' ||
    conclusion === 'startup_failure' ||
    conclusion === 'error'
  ) {
    return 'failure';
  }
  return 'success';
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

export function groupPullRequestChecks<T extends GitHubCheckRun>(
  checks: readonly T[],
): {
  readonly attention: readonly T[];
  readonly running: readonly T[];
  readonly completed: readonly T[];
} {
  const attention: T[] = [];
  const running: T[] = [];
  const completed: T[] = [];
  for (const check of checks) {
    const detailed = classifyCheckStatus(check);
    if (detailed === 'failure' || detailed === 'cancelled' || detailed === 'action-required') {
      attention.push(check);
    } else if (detailed === 'pending') {
      running.push(check);
    } else {
      completed.push(check);
    }
  }
  return { attention, running, completed };
}

export function summarizeChecks(
  checksStatus: PullRequestChecksStatus,
  checks: readonly GitHubCheckRun[],
): PullRequestChecksSummary {
  let passed = 0;
  let failed = 0;
  let running = 0;
  let pending = 0;
  let actionRequired = 0;
  let cancelled = 0;
  let skipped = 0;
  let neutral = 0;
  for (const check of checks) {
    const status = check.status.toLowerCase();
    const detailed = classifyCheckStatus(check);
    if (detailed === 'pending') {
      if (status === 'in_progress' || status === 'running') {
        running += 1;
      } else {
        pending += 1;
      }
    } else if (detailed === 'action-required') {
      actionRequired += 1;
    } else if (detailed === 'failure') {
      failed += 1;
    } else if (detailed === 'cancelled') {
      cancelled += 1;
    } else if (detailed === 'skipped') {
      skipped += 1;
    } else if (detailed === 'neutral') {
      neutral += 1;
    } else {
      passed += 1;
    }
  }
  return {
    status: checksStatus,
    total: checks.length,
    passed,
    failed,
    running,
    pending,
    actionRequired,
    cancelled,
    skipped,
    neutral,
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

export function resolvePullRequestPrimaryControl(input: {
  readonly pr: GitHubPullRequest | undefined;
  readonly repoInfo?: GitHubRepo;
  readonly checksSummary: PullRequestChecksSummary;
  readonly viewerLogin?: string;
}): PullRequestPrimaryControl {
  const { pr, repoInfo, checksSummary, viewerLogin } = input;
  if (!pr) {
    return null;
  }
  if (pr.status === 'merged') {
    return 'merged';
  }
  if (pr.status === 'closed') {
    return 'closed';
  }
  if (pr.mergeability === 'conflicting') {
    return 'resolve';
  }
  const canWrite = repoInfo
    ? repoInfo.permissions.push || repoInfo.permissions.maintain || repoInfo.permissions.admin
    : true;
  const isAuthor = Boolean(
    viewerLogin && pr.author?.login && viewerLogin.toLowerCase() === pr.author.login.toLowerCase(),
  );
  if (pr.isDraft) {
    return canWrite || isAuthor ? 'ready' : null;
  }
  if (pr.autoMergeMethod) {
    return 'auto-merge-armed';
  }
  if (!canWrite) {
    return null;
  }
  const checksNotPassing =
    checksSummary.total > 0 &&
    (checksSummary.failed > 0 ||
      checksSummary.cancelled > 0 ||
      checksSummary.running > 0 ||
      checksSummary.pending > 0 ||
      checksSummary.actionRequired > 0);
  if (checksNotPassing) {
    return 'enable-auto-merge';
  }
  return 'merge';
}

export function canEditPullRequestTitle(
  pr: GitHubPullRequest | undefined,
  repoInfo: GitHubRepo | undefined,
  viewerLogin: string | undefined,
): boolean {
  if (!pr) {
    return false;
  }
  if (
    viewerLogin &&
    pr.author?.login &&
    viewerLogin.toLowerCase() === pr.author.login.toLowerCase()
  ) {
    return true;
  }
  if (!repoInfo) {
    return true;
  }
  return repoInfo.permissions.push || repoInfo.permissions.maintain || repoInfo.permissions.admin;
}

type NormalizedReviewOutcome = 'approved' | 'changes-requested' | 'dismissed';

function normalizeReviewOutcome(decision: string | undefined): NormalizedReviewOutcome | null {
  switch (decision?.trim().toLowerCase().replaceAll('_', '-')) {
    case 'approved':
      return 'approved';
    case 'changes-requested':
      return 'changes-requested';
    case 'dismissed':
      return 'dismissed';
    default:
      return null;
  }
}

function newestCommitTimestamp(commits: readonly GitHubPullRequestCommit[]): number | null {
  let newest = Number.NEGATIVE_INFINITY;
  for (const commit of commits) {
    const value = ts(commit.committedAt);
    if (value > 0 && value > newest) {
      newest = value;
    }
  }
  return Number.isFinite(newest) ? newest : null;
}

interface LatestReviewOutcome {
  readonly login: string;
  readonly outcome: NormalizedReviewOutcome;
  readonly timestamp: number;
  readonly stale: boolean;
}

export function latestReviewOutcomes(
  reviews: readonly GitHubReview[],
  commits: readonly GitHubPullRequestCommit[],
): readonly LatestReviewOutcome[] {
  const newestCommit = newestCommitTimestamp(commits);
  const latest = new Map<string, LatestReviewOutcome>();
  for (const review of reviews) {
    const outcome = normalizeReviewOutcome(review.decision);
    if (outcome === null) {
      continue;
    }
    const login = (review.author?.login ?? `ghost:${review.id}`).toLowerCase();
    const submitted = ts(review.submittedAt);
    const existing = latest.get(login);
    if (existing !== undefined && existing.timestamp > submitted) {
      continue;
    }
    const stale = newestCommit !== null && submitted > 0 && submitted < newestCommit;
    latest.set(login, { login, outcome, timestamp: submitted, stale });
  }
  return [...latest.values()].filter((entry) => entry.outcome !== 'dismissed');
}

export function resolvePullRequestViewerReview(input: {
  readonly pr: GitHubPullRequest | undefined;
  readonly viewerLogin: string | undefined;
  readonly reviews: readonly GitHubReview[];
  readonly commits: readonly GitHubPullRequestCommit[];
}): PullRequestViewerReviewState {
  const { pr, viewerLogin, reviews, commits } = input;
  if (pr?.status !== 'open' || pr.isDraft || !viewerLogin) {
    return null;
  }
  const normalizedViewer = viewerLogin.toLowerCase();
  if (pr.author?.login.toLowerCase() === normalizedViewer) {
    return null;
  }
  const outcomes = latestReviewOutcomes(reviews, commits);
  const own = outcomes.find((entry) => entry.login === normalizedViewer);
  return own?.outcome === 'approved' && !own.stale ? 'approved' : 'approve';
}

export function countLatestApprovals(
  reviews: readonly GitHubReview[],
  commits: readonly GitHubPullRequestCommit[],
): number {
  return latestReviewOutcomes(reviews, commits).filter((entry) => entry.outcome === 'approved')
    .length;
}

export function deriveBaseFreshness(
  pr: GitHubPullRequest | undefined,
  repoInfo: GitHubRepo | undefined,
): PullRequestBaseFreshness | null {
  if (pr?.status !== 'open') {
    return null;
  }
  const isBehind = pr.mergeStateStatus.toUpperCase() === 'BEHIND' || pr.mergeability === 'behind';
  if (!isBehind || pr.mergeability === 'conflicting') {
    return null;
  }
  const canUpdate = repoInfo
    ? repoInfo.permissions.push || repoInfo.permissions.maintain || repoInfo.permissions.admin
    : true;
  return { behindBy: null, canUpdate };
}

export function seenPullRequestHead(
  currentSeen: string | undefined,
  latestHead: string | undefined,
): string | undefined {
  if (currentSeen) {
    return currentSeen;
  }
  return latestHead || undefined;
}

export function resolveUnseenHeadSha(
  seenHeadSha: string | undefined,
  latestHeadSha: string | undefined,
): string | undefined {
  if (!seenHeadSha || !latestHeadSha || seenHeadSha === latestHeadSha) {
    return undefined;
  }
  return latestHeadSha;
}
