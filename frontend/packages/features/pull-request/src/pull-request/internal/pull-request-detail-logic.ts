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
  PullRequestDetailTimelineOrder,
  PullRequestMergeActionState,
  PullRequestPrimaryControl,
  PullRequestReviewerOutcomeInfo,
  PullRequestTimelineConversationEntry,
  PullRequestTimelineItem,
  PullRequestViewerReviewState,
} from '../contract/pull-request.interface';

export const SUMMARY_COMMENT_PAGE = 10;

function ts(value: string | undefined): number {
  if (!value) {
    return 0;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function isBotLogin(login: string | undefined): boolean {
  if (!login) {
    return false;
  }
  return /\[bot\]$/i.test(login.trim());
}

export function isReviewDismissed(decision: string | undefined): boolean {
  return decision?.trim().toLowerCase() === 'dismissed';
}

function isVerdictReview(decision: string | undefined): boolean {
  const outcome = normalizeReviewOutcome(decision);
  return outcome === 'approved' || outcome === 'changes-requested';
}

export function buildAllConversationItems(
  comments: readonly GitHubComment[],
  reviewThreads: readonly GitHubReviewThread[],
  reviews: readonly GitHubReview[],
): PullRequestConversationItem[] {
  const commentItems: PullRequestConversationItem[] = comments.map((comment) => ({
    kind: 'comment',
    id: `comment:${comment.id}`,
    timestamp: comment.createdAt ?? '',
    comment,
  }));
  const threadItems: PullRequestConversationItem[] = reviewThreads
    .filter((thread) => thread.comments.length > 0)
    .map((reviewThread) => ({
      kind: 'review_thread',
      id: `thread:${reviewThread.nativeRef}`,
      timestamp: reviewThread.comments[0]?.createdAt ?? '',
      reviewThread,
    }));
  const reviewItems: PullRequestConversationItem[] = reviews
    .filter(
      (review) => review.body.trim().length > 0 || review.decision.toLowerCase() !== 'commented',
    )
    .map((review) => ({
      kind: 'review',
      id: `review:${review.id}`,
      timestamp: review.submittedAt ?? '',
      review,
    }));

  return [...commentItems, ...threadItems, ...reviewItems].sort(
    (a, b) => ts(a.timestamp) - ts(b.timestamp),
  );
}

export function countConversationItemComments(item: PullRequestConversationItem): number {
  return item.kind === 'review_thread' ? item.reviewThread.comments.length : 1;
}

export function countConversationComments(items: readonly PullRequestConversationItem[]): number {
  return items.reduce((total, item) => total + countConversationItemComments(item), 0);
}

export function filterConversationItems(
  items: readonly PullRequestConversationItem[],
  filter: PullRequestCommentFilter,
): PullRequestConversationItem[] {
  return items.filter((item) => {
    if (item.kind === 'comment') {
      return filter.showBots || !isBotLogin(item.comment.author?.login);
    }
    if (item.kind === 'review') {
      const dismissed = isReviewDismissed(item.review.decision);
      if (!filter.showResolved && dismissed) {
        return false;
      }
      if (
        !filter.showBots &&
        isBotLogin(item.review.author?.login) &&
        !isVerdictReview(item.review.decision)
      ) {
        return false;
      }
      return true;
    }
    if (!filter.showResolved && item.reviewThread.isResolved) {
      return false;
    }
    if (!filter.showBots) {
      return item.reviewThread.comments.some((comment) => !isBotLogin(comment.author?.login));
    }
    return true;
  });
}

export function buildConversationItems(
  comments: readonly GitHubComment[],
  reviewThreads: readonly GitHubReviewThread[],
  reviews: readonly GitHubReview[],
  filter: PullRequestCommentFilter,
): PullRequestConversationItem[] {
  return filterConversationItems(
    buildAllConversationItems(comments, reviewThreads, reviews),
    filter,
  );
}

export function pageConversationItems(
  items: readonly PullRequestConversationItem[],
  count: number,
): {
  readonly shown: readonly PullRequestConversationItem[];
  readonly hidden: number;
} {
  const shown = items.slice(Math.max(0, items.length - count));
  return { shown, hidden: items.length - shown.length };
}

type RawTimelineEntry =
  | Exclude<PullRequestTimelineItem, { readonly kind: 'comment_group' }>
  | {
      readonly kind: 'conversation_entry';
      readonly id: string;
      readonly timestamp: string;
      readonly entry: PullRequestTimelineConversationEntry;
    };

function appendReviewTimelineEntries(
  raw: RawTimelineEntry[],
  reviews: readonly GitHubReview[],
  newestCommit: number | null,
): void {
  for (const review of reviews) {
    const outcome = normalizeReviewOutcome(review.decision);
    if (outcome === null) {
      if (review.body.trim().length > 0) {
        raw.push({
          kind: 'conversation_entry',
          id: `review:${review.id}`,
          timestamp: review.submittedAt ?? '',
          entry: {
            kind: 'review',
            id: `review:${review.id}`,
            timestamp: review.submittedAt ?? '',
            review,
          },
        });
      }
      continue;
    }
    const submitted = ts(review.submittedAt);
    raw.push({
      kind: 'review',
      id: `review:${review.id}`,
      timestamp: review.submittedAt ?? '',
      review,
      stale: newestCommit !== null && submitted > 0 && submitted < newestCommit,
    });
  }
}

function groupTimelineEntries(
  ordered: readonly RawTimelineEntry[],
  order: PullRequestDetailTimelineOrder,
): PullRequestTimelineItem[] {
  const grouped: PullRequestTimelineItem[] = [];
  let entryRun: PullRequestTimelineConversationEntry[] = [];

  const flushComments = () => {
    if (entryRun.length === 0) {
      return;
    }
    const oldest = order === 'newest' ? entryRun.at(-1) : entryRun[0];
    const first = entryRun[0];
    grouped.push({
      kind: 'comment_group',
      id: `comment-group:${oldest?.id ?? grouped.length}`,
      timestamp: first?.timestamp ?? '',
      entries: entryRun,
    });
    entryRun = [];
  };

  for (const entry of ordered) {
    if (entry.kind === 'conversation_entry') {
      entryRun.push(entry.entry);
    } else {
      flushComments();
      grouped.push(entry);
    }
  }
  flushComments();
  return grouped;
}

export function buildTimelineItems(
  pr: GitHubPullRequest | undefined,
  commits: readonly GitHubPullRequestCommit[],
  comments: readonly GitHubComment[],
  reviews: readonly GitHubReview[],
  reviewThreads: readonly GitHubReviewThread[] = [],
  order: PullRequestDetailTimelineOrder = 'newest',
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
      kind: 'conversation_entry',
      id: `comment:${comment.id}`,
      timestamp: comment.createdAt ?? '',
      entry: {
        kind: 'comment',
        id: `comment:${comment.id}`,
        timestamp: comment.createdAt ?? '',
        comment,
      },
    });
  }
  for (const reviewThread of reviewThreads) {
    if (reviewThread.comments.length > 0) {
      raw.push({
        kind: 'review_thread',
        id: `thread:${reviewThread.nativeRef}`,
        timestamp: reviewThread.comments[0]?.createdAt ?? '',
        reviewThread,
      });
    }
  }
  appendReviewTimelineEntries(raw, reviews, newestCommitTimestamp(commits));
  if (pr.mergedAt) {
    raw.push({ kind: 'merged', id: `merged:${pr.number}`, timestamp: pr.mergedAt });
  } else if (pr.closedAt) {
    raw.push({ kind: 'closed', id: `closed:${pr.number}`, timestamp: pr.closedAt });
  }

  raw.sort((a, b) => ts(b.timestamp) - ts(a.timestamp));
  const ordered = order === 'newest' ? raw : raw.toReversed();
  return groupTimelineEntries(ordered, order);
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

export function canEditPullRequestLabels(repoInfo: GitHubRepo | undefined): boolean {
  if (!repoInfo) {
    return true;
  }
  return (
    repoInfo.permissions.triage ||
    repoInfo.permissions.push ||
    repoInfo.permissions.maintain ||
    repoInfo.permissions.admin
  );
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

interface InternalReviewOutcome {
  readonly key: string;
  readonly login: string;
  readonly actor?: GitHubReview['author'];
  readonly outcome: NormalizedReviewOutcome;
  readonly timestamp: number;
  readonly stale: boolean;
}

export function latestReviewOutcomes(
  reviews: readonly GitHubReview[],
  commits: readonly GitHubPullRequestCommit[],
): readonly PullRequestReviewerOutcomeInfo[] {
  const newestCommit = newestCommitTimestamp(commits);
  const latest = new Map<string, InternalReviewOutcome>();
  for (const review of reviews) {
    const outcome = normalizeReviewOutcome(review.decision);
    if (outcome === null) {
      continue;
    }
    const key = review.author?.login ?? `ghost:${review.id}`;
    const login = key.toLowerCase();
    const submitted = ts(review.submittedAt);
    const existing = latest.get(login);
    if (existing !== undefined && existing.timestamp > submitted) {
      continue;
    }
    const stale = newestCommit !== null && submitted > 0 && submitted < newestCommit;
    latest.set(login, {
      key,
      login,
      actor: review.author,
      outcome,
      timestamp: submitted,
      stale,
    });
  }
  return [...latest.values()].filter(
    (entry): entry is PullRequestReviewerOutcomeInfo => entry.outcome !== 'dismissed',
  );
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
