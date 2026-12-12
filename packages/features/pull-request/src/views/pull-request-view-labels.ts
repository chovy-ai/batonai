import type { MessageParams, ScopedTranslator } from '@batonai/ui';
import type {
  PullRequestActionsMenuLabels,
  PullRequestChangeBreakdownLabels,
  PullRequestChecksKind,
  PullRequestDisplayMenuLabels,
  PullRequestFilterChoice,
  PullRequestFilterMenuLabels,
  PullRequestListRowItem,
  PullRequestMergeButtonLabels,
  PullRequestReviewerItem,
  PullRequestReviewKind,
  PullRequestStatusKind,
  PullRequestTimelineRowItem,
} from '@batonai/ui/components';
import type {
  IPullRequestDetailModel,
  PullRequestAvailability,
  PullRequestChecksSummary,
} from '../pull-request/pull-request.interface';
import type { pullRequestMessages } from './pull-request-i18n';

export type PullRequestTranslator =
  typeof pullRequestMessages extends ScopedTranslator<infer K>
    ? (key: K, params?: MessageParams) => string
    : never;

export function mapCheckRunStatus(status: string, conclusion: string): PullRequestChecksKind {
  const normalizedStatus = status.toLowerCase();
  const normalizedConclusion = conclusion.toLowerCase();
  if (normalizedStatus === 'in_progress') {
    return 'running';
  }
  if (
    normalizedStatus === 'queued' ||
    normalizedStatus === 'pending' ||
    normalizedStatus === 'waiting'
  ) {
    return 'pending';
  }
  if (normalizedConclusion === 'success') {
    return 'passed';
  }
  if (
    normalizedConclusion === 'failure' ||
    normalizedConclusion === 'timed_out' ||
    normalizedConclusion === 'action_required' ||
    normalizedConclusion === 'startup_failure'
  ) {
    return 'failed';
  }
  if (normalizedConclusion === 'cancelled' || normalizedConclusion === 'stale') {
    return 'cancelled';
  }
  return 'none';
}

export function formatChecksSummaryText(
  t: PullRequestTranslator,
  summary: PullRequestChecksSummary,
): string {
  if (summary.total === 0) {
    return t('checksNone');
  }
  if (summary.failed > 0) {
    return t('checksFailed', { failed: summary.failed });
  }
  if (summary.running + summary.pending > 0) {
    return t('checksRunning', { running: summary.running + summary.pending });
  }
  return t('checksPassed', { passed: summary.passed, total: summary.total });
}

export function buildDetailHeaderLabels(t: PullRequestTranslator): {
  readonly merge: PullRequestMergeButtonLabels;
  readonly actions: PullRequestActionsMenuLabels;
  readonly breakdown: PullRequestChangeBreakdownLabels;
} {
  return {
    merge: {
      merge: t('mergePullRequest'),
      confirm: t('confirm'),
      methodMerge: t('mergeMethodMerge'),
      methodSquash: t('mergeMethodSquash'),
      methodRebase: t('mergeMethodRebase'),
      deleteBranchAfterMerge: t('deleteBranchAfterMerge'),
      optionsAriaLabel: t('mergeOptions'),
    },
    actions: {
      moreActions: t('moreActions'),
      closePr: t('closePullRequest'),
      reopenPr: t('reopenPullRequest'),
      convertToDraft: t('convertToDraft'),
      markReady: t('markReadyForReview'),
      updateBranch: t('updateBranch'),
      enableAutoMerge: t('enableAutoMerge'),
      disableAutoMerge: t('disableAutoMerge'),
      copyLink: t('copyLink'),
      openOnGithub: t('openOnGithub'),
      refresh: t('refresh'),
    },
    breakdown: {
      code: t('changeBreakdownCode'),
      tests: t('changeBreakdownTests'),
      docs: t('changeBreakdownDocs'),
      generated: t('changeBreakdownGenerated'),
    },
  };
}

export function buildFilterMenuOptions(t: PullRequestTranslator): {
  readonly filterLabels: PullRequestFilterMenuLabels;
  readonly displayLabels: PullRequestDisplayMenuLabels;
  readonly stateOptions: readonly PullRequestFilterChoice[];
  readonly involvementOptions: readonly PullRequestFilterChoice[];
  readonly draftOptions: readonly PullRequestFilterChoice[];
  readonly reviewOptions: readonly PullRequestFilterChoice[];
  readonly checksOptions: readonly PullRequestFilterChoice[];
  readonly sortOptions: readonly PullRequestFilterChoice[];
  readonly groupOptions: readonly PullRequestFilterChoice[];
} {
  return {
    filterLabels: {
      trigger: t('filtersButton'),
      state: t('filterStateLabel'),
      involvement: t('filterInvolvementLabel'),
      repository: t('filterRepositoryLabel'),
      author: t('filterAuthorLabel'),
      labels: t('labelsHeading'),
      draft: t('filterDraftLabel'),
      review: t('filterReviewLabel'),
      checks: t('filterChecksLabel'),
      anyLabel: t('filterAnyLabel'),
      clearFilters: t('clearFilters'),
    },
    displayLabels: {
      trigger: t('displayButton'),
      sortBy: t('sortByLabel'),
      groupBy: t('groupByLabel'),
      directionAsc: t('sortAsc'),
      directionDesc: t('sortDesc'),
    },
    stateOptions: [
      { value: 'open', label: t('filterStateOpen') },
      { value: 'closed', label: t('filterStateClosed') },
      { value: 'all', label: t('filterStateAll') },
    ],
    involvementOptions: [
      { value: 'all', label: t('filterInvolvementAll') },
      { value: 'authored', label: t('filterInvolvementAuthored') },
      { value: 'review_requested', label: t('filterInvolvementReviewRequested') },
      { value: 'involved', label: t('filterInvolvementInvolved') },
    ],
    draftOptions: [
      { value: 'all', label: t('filterDraftAll') },
      { value: 'ready', label: t('filterDraftReady') },
      { value: 'draft', label: t('filterDraftOnly') },
    ],
    reviewOptions: [
      { value: 'all', label: t('filterReviewAll') },
      { value: 'approved', label: t('filterReviewApproved') },
      { value: 'changes_requested', label: t('filterReviewChangesRequested') },
      { value: 'pending', label: t('filterReviewPending') },
      { value: 'none', label: t('filterReviewNone') },
    ],
    checksOptions: [
      { value: 'all', label: t('filterChecksAll') },
      { value: 'passed', label: t('filterChecksPassed') },
      { value: 'failed', label: t('filterChecksFailed') },
      { value: 'running', label: t('filterChecksRunning') },
      { value: 'pending', label: t('filterChecksPending') },
    ],
    sortOptions: [
      { value: 'updated', label: t('sortUpdated') },
      { value: 'created', label: t('sortCreated') },
      { value: 'number', label: t('sortNumber') },
    ],
    groupOptions: [
      { value: 'repository', label: t('groupRepository') },
      { value: 'status', label: t('groupStatus') },
      { value: 'author', label: t('groupAuthor') },
      { value: 'none', label: t('groupNone') },
    ],
  };
}

export interface PullRequestUnavailableCopy {
  readonly title: string;
  readonly description: string;
  readonly commandHint?: string;
}

export function resolveUnavailableCopy(
  availability: PullRequestAvailability,
  t: PullRequestTranslator,
): PullRequestUnavailableCopy | undefined {
  switch (availability) {
    case 'gh_missing':
      return {
        title: t('ghMissingTitle'),
        description: t('ghMissingDescription'),
        commandHint: 'gh auth login',
      };
    case 'unauthenticated':
      return {
        title: t('unauthenticatedTitle'),
        description: t('unauthenticatedDescription'),
        commandHint: 'gh auth login',
      };
    case 'no_repository':
      return {
        title: t('noRepositoryTitle'),
        description: t('noRepositoryDescription'),
      };
    default:
      return undefined;
  }
}

export function translatePrStatus(
  t: PullRequestTranslator,
  status: PullRequestStatusKind,
  isDraft: boolean,
): string {
  if (status === 'open' && isDraft) {
    return t('statusDraft');
  }
  if (status === 'merged') {
    return t('statusMerged');
  }
  if (status === 'closed') {
    return t('statusClosed');
  }
  return t('statusOpen');
}

export function translateChecksStatus(
  t: PullRequestTranslator,
  status: PullRequestChecksKind,
): string | undefined {
  switch (status) {
    case 'passed':
      return t('filterChecksPassed');
    case 'failed':
      return t('filterChecksFailed');
    case 'running':
      return t('filterChecksRunning');
    case 'pending':
      return t('filterChecksPending');
    case 'cancelled':
      return t('checksCancelledLabel');
    default:
      return undefined;
  }
}

export function translateReviewStatus(
  t: PullRequestTranslator,
  status: PullRequestReviewKind,
): string | undefined {
  switch (status) {
    case 'approved':
      return t('filterReviewApproved');
    case 'changes_requested':
      return t('filterReviewChangesRequested');
    case 'pending':
      return t('filterReviewPending');
    default:
      return undefined;
  }
}

export function buildPrRowId(host: string, owner: string, repo: string, number: number): string {
  return `${host.toLowerCase()}:${owner.toLowerCase()}/${repo.toLowerCase()}#${number}`;
}

export function toListRowItem(pr: {
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
  readonly number: number;
  readonly title: string;
  readonly htmlUrl: string;
  readonly status: PullRequestStatusKind;
  readonly isDraft: boolean;
  readonly mergeability: string;
  readonly author?: {
    readonly login: string;
    readonly avatarUrl?: string;
    readonly htmlUrl?: string;
  };
  readonly headBranch: string;
  readonly additions: number;
  readonly deletions: number;
  readonly checksStatus: PullRequestChecksKind;
  readonly reviewStatus: PullRequestReviewKind;
  readonly labels: readonly {
    readonly name: string;
    readonly color?: string;
    readonly description?: string;
  }[];
  readonly updatedAt?: string;
}): PullRequestListRowItem {
  return {
    id: buildPrRowId(pr.host, pr.owner, pr.repo, pr.number),
    host: pr.host,
    owner: pr.owner,
    repo: pr.repo,
    number: pr.number,
    title: pr.title,
    htmlUrl: pr.htmlUrl,
    status: pr.status,
    isDraft: pr.isDraft,
    hasConflicts: pr.mergeability === 'conflicting',
    author: pr.author,
    headBranch: pr.headBranch,
    additions: pr.additions,
    deletions: pr.deletions,
    checksStatus: pr.checksStatus,
    reviewStatus: pr.reviewStatus,
    labels: pr.labels,
    updatedAt: pr.updatedAt ?? '',
  };
}

export function translateReviewState(t: PullRequestTranslator, state: string): string {
  const upper = state.toUpperCase();
  if (upper === 'APPROVED') {
    return t('filterReviewApproved');
  }
  if (upper === 'CHANGES_REQUESTED') {
    return t('filterReviewChangesRequested');
  }
  return t('reviewCommentedState');
}

export function buildReviewerItems(
  detail: IPullRequestDetailModel,
  t: PullRequestTranslator,
): PullRequestReviewerItem[] {
  const byLogin = new Map<string, PullRequestReviewerItem>();
  for (const reviewer of detail.pullRequest?.requestedReviewers ?? []) {
    byLogin.set(reviewer.login.toLowerCase(), {
      actor: reviewer,
      verdict: 'pending',
      verdictLabel: t('filterReviewPending'),
    });
  }
  for (const review of detail.reviews) {
    const login = review.author?.login;
    if (!login || !review.author) {
      continue;
    }
    const upper = review.decision.toUpperCase();
    const verdict: PullRequestReviewKind =
      upper === 'APPROVED'
        ? 'approved'
        : upper === 'CHANGES_REQUESTED'
          ? 'changes_requested'
          : 'none';
    byLogin.set(login.toLowerCase(), {
      actor: review.author,
      verdict,
      verdictLabel: translateReviewState(t, review.decision),
    });
  }
  return [...byLogin.values()];
}

export function mapTimelineRowItems(
  detail: IPullRequestDetailModel,
  t: PullRequestTranslator,
): PullRequestTimelineRowItem[] {
  return detail.timelineItems.map((entry): PullRequestTimelineRowItem => {
    switch (entry.kind) {
      case 'opened':
        return {
          kind: 'opened',
          id: entry.id,
          timestamp: entry.timestamp,
          actor: { login: entry.authorLogin, avatarUrl: entry.authorAvatarUrl },
          label: t('timelineOpened'),
        };
      case 'commit':
        return {
          kind: 'commit',
          id: entry.id,
          timestamp: entry.timestamp,
          sha: entry.commit.sha,
          message: entry.commit.message,
          authorLabel: entry.commit.authorLogin || entry.commit.authorName,
          htmlUrl: entry.commit.htmlUrl || undefined,
        };
      case 'comment_group':
        return {
          kind: 'comment_group',
          id: entry.id,
          timestamp: entry.timestamp,
          groupLabel: t('timelineCommentsGrouped', { count: entry.comments.length }),
          comments: entry.comments.map((comment) => ({
            id: comment.id,
            actor: comment.author,
            body: comment.body,
            timestamp: comment.createdAt ?? '',
          })),
        };
      case 'review':
        return {
          kind: 'review',
          id: entry.id,
          timestamp: entry.timestamp,
          actor: entry.review.author,
          state: entry.review.decision,
          verdictLabel: translateReviewState(t, entry.review.decision),
          body: entry.review.body,
        };
      case 'merged':
        return {
          kind: 'merged',
          id: entry.id,
          timestamp: entry.timestamp,
          label: t('timelineMerged'),
        };
      default:
        return {
          kind: 'closed',
          id: entry.id,
          timestamp: entry.timestamp,
          label: t('timelineClosed'),
        };
    }
  });
}
