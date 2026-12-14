import type { MessageParams, ScopedTranslator } from '@batonai/ui';
import {
  normalizePullRequestReviewOutcome,
  type PullRequestActionsMenuLabels,
  type PullRequestApproveActionLabels,
  type PullRequestBaseBranchDialogLabels,
  type PullRequestBaseBranchLabels,
  type PullRequestChangeBreakdownLabels,
  type PullRequestCheckStatus,
  type PullRequestChecksKind,
  type PullRequestCommentCardLabels,
  type PullRequestCompactOption,
  type PullRequestDetailSkeletonLabels,
  type PullRequestFilterChoice,
  type PullRequestFilterMenuLabels,
  type PullRequestLabelPickerLabels,
  type PullRequestListHeaderLabels,
  type PullRequestListRightPanelLabels,
  type PullRequestListRowItem,
  type PullRequestMarkdownEditorLabels,
  type PullRequestMergeButtonLabels,
  type PullRequestMergeMethodKind,
  type PullRequestPrimaryActionLabels,
  type PullRequestReviewerItem,
  type PullRequestReviewKind,
  type PullRequestReviewOutcome,
  type PullRequestReviewThreadCardLabels,
  type PullRequestSavedViewsMenuLabels,
  type PullRequestSpeedActionsLabels,
  type PullRequestStatusKind,
  type PullRequestTimelineLabels,
  type PullRequestTimelineRowItem,
} from '@batonai/ui/components';
import {
  CalendarArrowDown,
  CalendarArrowUp,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  CircleX,
  Clock,
  Eye,
  EyeOff,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Layers,
  ListChecks,
  Maximize2,
  Minimize2,
  PenLine,
  UserLock,
} from '@batonai/ui/icons';
import type {
  IPullRequestDetailModel,
  PullRequestAvailability,
  PullRequestChecksSummary,
} from '../pull-request/contract/pull-request.interface';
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

export function mapDetailedCheckStatus(status: string, conclusion: string): PullRequestCheckStatus {
  const normalizedStatus = status.toLowerCase();
  const normalizedConclusion = conclusion.toLowerCase();
  if (normalizedStatus === 'in_progress' || normalizedStatus === 'running') {
    return 'running';
  }
  if (
    normalizedStatus === 'queued' ||
    normalizedStatus === 'pending' ||
    normalizedStatus === 'waiting' ||
    normalizedStatus === 'requested'
  ) {
    return 'pending';
  }
  if (normalizedConclusion === 'action_required') {
    return 'action-required';
  }
  if (normalizedConclusion === 'success') {
    return 'passed';
  }
  if (normalizedConclusion === 'cancelled' || normalizedConclusion === 'stale') {
    return 'cancelled';
  }
  if (normalizedConclusion === 'skipped') {
    return 'skipped';
  }
  if (normalizedConclusion === 'neutral') {
    return 'neutral';
  }
  if (
    normalizedConclusion === 'failure' ||
    normalizedConclusion === 'timed_out' ||
    normalizedConclusion === 'startup_failure' ||
    normalizedConclusion === 'error'
  ) {
    return 'failed';
  }
  return 'neutral';
}

export function translateDetailedCheckStatus(
  t: PullRequestTranslator,
  status: PullRequestCheckStatus,
): string {
  switch (status) {
    case 'passed':
      return t('filterChecksPassed');
    case 'failed':
      return t('filterChecksFailed');
    case 'running':
    case 'pending':
      return t('filterChecksRunning');
    case 'action-required':
      return t('checksAwaitingAction');
    case 'cancelled':
      return t('checksCancelledLabel');
    case 'skipped':
      return t('checksSkippedLabel');
    default:
      return t('checksNeutralLabel');
  }
}

export function formatChecksHeading(
  t: PullRequestTranslator,
  summary: PullRequestChecksSummary,
): string {
  if (summary.total === 0) {
    return t('checksHeading');
  }
  if (summary.failed + summary.cancelled > 0) {
    return t('checksFailingHeading');
  }
  if (summary.running + summary.pending + summary.actionRequired > 0) {
    return t('checksPendingHeading');
  }
  return t('checksAllPassedHeading');
}

export function formatChecksSummaryText(
  t: PullRequestTranslator,
  summary: PullRequestChecksSummary,
): string {
  if (summary.total === 0) {
    return t('checksNone');
  }
  const failedTotal = summary.failed + summary.cancelled;
  if (failedTotal > 0) {
    return t('checksSummaryFailing', { failed: failedTotal, total: summary.total });
  }
  if (summary.actionRequired > 0) {
    return t('checksSummaryAwaitingAction', { count: summary.actionRequired });
  }
  const activeTotal = summary.running + summary.pending;
  if (activeTotal > 0) {
    return t('checksSummaryRunning', { pending: activeTotal, total: summary.total });
  }
  if (summary.passed === summary.total) {
    return t('checksSummaryAllPassed');
  }
  return t('checksSummaryPassing', { passed: summary.passed, total: summary.total });
}

export function translateMergeMethodLabel(
  t: PullRequestTranslator,
  method: PullRequestMergeMethodKind,
): string {
  if (method === 'merge') {
    return t('mergeMethodMerge');
  }
  if (method === 'rebase') {
    return t('mergeMethodRebase');
  }
  return t('mergeMethodSquash');
}

export function buildDetailHeaderLabels(
  t: PullRequestTranslator,
  selectedMethod: PullRequestMergeMethodKind = 'squash',
  baseBranch = 'main',
): {
  readonly merge: PullRequestMergeButtonLabels;
  readonly primary: PullRequestPrimaryActionLabels;
  readonly approve: PullRequestApproveActionLabels;
  readonly actions: PullRequestActionsMenuLabels;
  readonly baseBranch: PullRequestBaseBranchLabels;
  readonly baseBranchDialog: PullRequestBaseBranchDialogLabels;
  readonly breakdown: PullRequestChangeBreakdownLabels;
  readonly skeleton: PullRequestDetailSkeletonLabels;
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
    primary: {
      readyForReview: t('markReadyForReview'),
      resolveConflicts: t('resolveConflicts'),
      mergeLabel: translateMergeMethodLabel(t, selectedMethod),
      mergingLabel: t('merging'),
      confirmMerge: t('confirmMerge'),
      enableAutoMerge: t('enableAutoMerge'),
      enablingAutoMerge: t('enablingAutoMerge'),
      confirmAutoMerge: t('confirmAutoMerge'),
      autoMergeArmed: t('autoMergeActiveBadge'),
      autoMergeArmedTooltip: t('autoMergeArmedTooltip'),
      mergedLabel: t('statusMerged'),
      closedLabel: t('statusClosed'),
    },
    approve: {
      approve: t('approve'),
      approving: t('approving'),
      confirmApprove: t('confirmApprove'),
      approved: t('filterReviewApproved'),
      finishReview: t('finishReview'),
      approvedToastTitle: t('approvedToastTitle'),
      approveFailedTitle: t('approveFailedTitle'),
    },
    actions: {
      moreActions: t('moreActions'),
      refreshing: t('refreshingDetail'),
      closePr: t('closePullRequest'),
      confirmClose: t('confirmClose'),
      reopenPr: t('reopenPullRequest'),
      convertToDraft: t('convertToDraft'),
      markReady: t('markReadyForReview'),
      mergeNow: t('mergeNow'),
      confirmMerge: t('confirmMerge'),
      updateBranch: t('updateBranch'),
      changeBaseBranch: t('baseBranchEdit'),
      enableAutoMerge: t('enableAutoMerge'),
      confirmAutoMerge: t('confirmAutoMerge'),
      disableAutoMerge: t('disableAutoMerge'),
      methodSquash: t('mergeMethodSquash'),
      methodMerge: t('mergeMethodMerge'),
      methodRebase: t('mergeMethodRebase'),
      deleteBranchAfterMerge: t('deleteBranchAfterMerge'),
      copyLink: t('copyLink'),
      copyNumber: t('copyPrNumber'),
      openOnGithub: t('openOnGithub'),
      refresh: t('refresh'),
    },
    baseBranch: {
      behindSummary: t('baseBranchBehindSummary', { baseBranch }),
      cleanMergeHint: t('baseBranchCleanMergeHint'),
      updateBranch: t('updateBranch'),
    },
    baseBranchDialog: {
      title: t('changeBaseBranchTitle'),
      description: t('changeBaseBranchDescription'),
      inputLabel: t('changeBaseBranchInputLabel'),
      save: t('save'),
      cancel: t('cancel'),
    },
    breakdown: {
      code: t('changeBreakdownCode'),
      tests: t('changeBreakdownTests'),
      mocks: t('changeBreakdownMocks'),
      docs: t('changeBreakdownDocs'),
      generated: t('changeBreakdownGenerated'),
      total: t('changeBreakdownTotal'),
    },
    skeleton: {
      loading: t('loadingDetail'),
      updatedPrefix: t('updatedRelativePrefix'),
      copyCheckout: t('copyCheckoutCommand'),
      copiedCheckout: t('checkoutCommandCopied'),
      copyBranch: t('copyBranch'),
      copiedBranch: t('copied'),
      reviewersHeading: t('reviewersHeading'),
      labelsHeading: t('labelsHeading'),
      noLabels: t('noLabels'),
      descriptionHeading: t('descriptionHeading'),
      checksPending: t('checksPendingHeading'),
      checksFailing: t('checksFailingHeading'),
    },
  };
}

export function buildFilterMenuOptions(t: PullRequestTranslator): {
  readonly filterLabels: PullRequestFilterMenuLabels;
  readonly stateOptions: readonly PullRequestFilterChoice[];
  readonly involvementOptions: readonly PullRequestFilterChoice[];
  readonly draftOptions: readonly PullRequestFilterChoice[];
  readonly reviewOptions: readonly PullRequestFilterChoice[];
  readonly checksOptions: readonly PullRequestFilterChoice[];
  readonly sortOptions: readonly PullRequestCompactOption[];
} {
  return {
    filterLabels: {
      trigger: t('filtersButton'),
      state: t('filterStateLabel'),
      involvement: t('filterInvolvementLabel'),
      project: t('filterProjectLabel'),
      author: t('filterAuthorLabel'),
      labels: t('labelsHeading'),
      draft: t('filterDraftLabel'),
      review: t('filterReviewLabel'),
      checks: t('filterChecksLabel'),
      anyone: t('filterAnyone'),
      anyLabel: t('filterAnyLabel'),
      searchAuthorsPlaceholder: t('searchAuthorsPlaceholder'),
      noAuthorsFound: t('noAuthorsFound'),
      formatAuthorMergedCount: (count) => t('authorMergedCount', { count }),
      searchLabelsPlaceholder: t('searchLabelsPlaceholder'),
      noLabelsFound: t('noLabelsFound'),
      formatSelectedLabelsCount: (count) => t('selectedLabelsCount', { count }),
      unavailableSuffix: t('filterOptionUnavailable'),
      clearFilters: t('clearFilters'),
    },
    stateOptions: [
      { value: 'all', label: t('filterStateAll'), icon: Layers },
      { value: 'open', label: t('filterStateOpen'), icon: GitPullRequestArrow },
      { value: 'closed', label: t('filterStateClosed'), icon: GitPullRequestClosed },
      { value: 'merged', label: t('filterStateMerged'), icon: GitMerge },
    ],
    involvementOptions: [
      { value: 'all', label: t('filterInvolvementAll'), icon: Layers },
      { value: 'reviewing', label: t('filterInvolvementReviewing'), icon: Eye },
      { value: 'authored', label: t('filterInvolvementAuthored'), icon: PenLine },
    ],
    draftOptions: [
      { value: 'all', label: t('filterDraftAll'), icon: Layers },
      { value: 'only', label: t('filterDraftOnly'), icon: GitPullRequestDraft },
      { value: 'hide', label: t('filterDraftHide'), icon: EyeOff },
    ],
    reviewOptions: [
      { value: 'all', label: t('filterReviewAll'), icon: Layers },
      { value: 'approved', label: t('filterReviewApproved'), icon: CircleCheck },
      { value: 'changes_requested', label: t('filterReviewChangesRequested'), icon: CircleX },
      { value: 'pending', label: t('filterReviewPending'), icon: CircleDashed },
      { value: 'none', label: t('filterReviewNone'), icon: CircleSlash },
    ],
    checksOptions: [
      { value: 'all', label: t('filterChecksAll'), icon: Layers },
      { value: 'passed', label: t('filterChecksPassed'), icon: CircleCheck },
      { value: 'failed', label: t('filterChecksFailed'), icon: CircleX },
    ],
    sortOptions: [
      { value: 'ready', label: t('sortReady'), icon: ListChecks },
      { value: 'blocked', label: t('sortBlocked'), icon: UserLock },
      { value: 'updated', label: t('sortUpdated'), icon: Clock },
      { value: 'newest', label: t('sortNewest'), icon: CalendarArrowDown },
      { value: 'oldest', label: t('sortOldest'), icon: CalendarArrowUp },
      { value: 'largest', label: t('sortLargest'), icon: Maximize2 },
      { value: 'smallest', label: t('sortSmallest'), icon: Minimize2 },
    ],
  };
}

export function buildSavedViewsLabels(t: PullRequestTranslator): PullRequestSavedViewsMenuLabels {
  return {
    triggerAriaLabel: t('savedViewsTriggerAria'),
    defaultTriggerText: t('savedViewsDefault'),
    modifiedAriaLabel: t('savedViewModifiedAria'),
    saveCurrentView: t('saveCurrentView'),
    updateSavedView: t('updateSavedView'),
    renameView: t('renameView'),
    deleteView: t('deleteView'),
    saveTitle: t('saveViewTitle'),
    renameTitle: t('renameViewTitle'),
    description: t('saveViewDescription'),
    nameLabel: t('viewNameLabel'),
    namePlaceholder: t('viewNamePlaceholder'),
    cancel: t('cancel'),
    save: t('save'),
    duplicateNameError: t('viewNameDuplicateError'),
    nameTooLongError: t('viewNameTooLongError'),
  };
}

export function buildHeaderLabels(t: PullRequestTranslator): PullRequestListHeaderLabels {
  return {
    pageTitle: t('pageTitle'),
    breadcrumbAriaLabel: t('breadcrumbAriaLabel'),
    filterByState: t('filterByStateAria'),
    filterByInvolvement: t('filterByInvolvementAria'),
    searchPullRequests: t('searchPullRequestsAria'),
    refreshPullRequests: t('refreshPullRequestsAria'),
    toggleRightPanel: t('toggleRightPanel'),
    rightPanelUnavailable: t('rightPanelSelectFirst'),
    maximizePanel: t('maximizeRightPanel'),
    restorePanel: t('restoreRightPanel'),
  };
}

export function buildRightPanelLabels(t: PullRequestTranslator): PullRequestListRightPanelLabels {
  return {
    panelTitle: t('prPanelTitle'),
    resizeLabel: t('resizePanelsLabel'),
    closeTab: t('closeTab'),
    closeOthers: t('closeOtherTabs'),
    closeToRight: t('closeTabsToRight'),
    closeAll: t('closeAllTabs'),
    maximize: t('maximizeRightPanel'),
    restore: t('restoreRightPanel'),
    closePanel: t('closeRightPanel'),
  };
}

export function buildSpeedActionLabels(
  t: PullRequestTranslator,
  number: number,
): PullRequestSpeedActionsLabels {
  return {
    groupLabel: t('speedActionGroup', { number }),
    close: t('speedActionClose'),
    closeTooltip: t('speedActionCloseTooltip'),
    merge: t('speedActionMerge'),
    mergeTooltip: t('speedActionMergeTooltip'),
    ready: t('speedActionReady'),
    readyTooltip: t('speedActionReadyTooltip'),
    reopen: t('speedActionReopen'),
    reopenTooltip: t('speedActionReopenTooltip'),
  };
}

export function translateGroupLabel(t: PullRequestTranslator, id: string): string {
  if (id === 'authored') {
    return t('groupAuthored');
  }
  if (id === 'reviewRequested') {
    return t('groupReviewRequested');
  }
  if (id === 'others') {
    return t('groupOthers');
  }
  return '';
}

export function mapRowChecksToViews(
  rowChecks: Readonly<
    Record<
      string,
      readonly {
        readonly nativeRef: string;
        readonly jobId: number;
        readonly name: string;
        readonly workflowName: string;
        readonly status: string;
        readonly conclusion: string;
        readonly detailsUrl: string;
      }[]
    >
  >,
  t?: PullRequestTranslator,
): Record<
  string,
  readonly {
    readonly id: string;
    readonly name: string;
    readonly workflowName?: string;
    readonly status: PullRequestChecksKind;
    readonly statusText: string;
    readonly jobId: number;
    readonly detailsUrl?: string;
  }[]
> {
  const mapped: Record<
    string,
    readonly {
      readonly id: string;
      readonly name: string;
      readonly workflowName?: string;
      readonly status: PullRequestChecksKind;
      readonly statusText: string;
      readonly jobId: number;
      readonly detailsUrl?: string;
    }[]
  > = {};
  for (const [key, runs] of Object.entries(rowChecks)) {
    mapped[key] = runs.map((run) => {
      const status = mapCheckRunStatus(run.status, run.conclusion);
      return {
        id: run.nativeRef || `${run.jobId}:${run.name}`,
        name: run.name,
        workflowName: run.workflowName || undefined,
        status,
        statusText:
          (t ? translateChecksStatus(t, status) : undefined) ?? run.conclusion ?? run.status,
        jobId: run.jobId,
        detailsUrl: run.detailsUrl || undefined,
      };
    });
  }
  return mapped;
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
  return `${(host || 'github.com').toLowerCase()}/${owner.toLowerCase()}/${repo.toLowerCase()}#${number}`;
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
  if (upper === 'DISMISSED') {
    return t('reviewDismissed');
  }
  return t('reviewCommentedState');
}

export function translateReviewOutcomeStaleLabel(
  t: PullRequestTranslator,
  outcome: PullRequestReviewOutcome,
): string {
  if (outcome === 'approved') {
    return t('approvedStale');
  }
  if (outcome === 'changes-requested') {
    return t('changesRequestedStale');
  }
  return t('dismissedStale');
}

function toReviewerVerdict(
  outcome: PullRequestReviewOutcome | null,
): PullRequestReviewerItem['verdict'] {
  if (outcome === 'approved') {
    return 'approved';
  }
  if (outcome === 'changes-requested') {
    return 'changes_requested';
  }
  return 'pending';
}

function resolveReviewerVerdictLabel(
  t: PullRequestTranslator,
  outcome: PullRequestReviewOutcome | null,
  stale: boolean,
): string {
  if (!outcome) {
    return t('filterReviewPending');
  }
  return stale ? translateReviewOutcomeStaleLabel(t, outcome) : translateReviewState(t, outcome);
}

export function buildReviewerItems(
  detail: IPullRequestDetailModel,
  t: PullRequestTranslator,
): PullRequestReviewerItem[] {
  const outcomeByLogin = new Map(
    detail.reviewerOutcomes.map((entry) => [entry.login, entry] as const),
  );
  const items: PullRequestReviewerItem[] = [];
  const seen = new Set<string>();

  for (const reviewer of detail.pullRequest?.requestedReviewers ?? []) {
    const login = reviewer.login.toLowerCase();
    seen.add(login);
    const entry = outcomeByLogin.get(login);
    const outcome = entry?.outcome ?? null;
    const stale = entry?.stale ?? false;
    items.push({
      actor: reviewer,
      verdict: toReviewerVerdict(outcome),
      outcome,
      stale,
      verdictLabel: resolveReviewerVerdictLabel(t, outcome, stale),
    });
  }

  for (const entry of detail.reviewerOutcomes) {
    if (seen.has(entry.login) || !entry.actor) {
      continue;
    }
    seen.add(entry.login);
    items.push({
      actor: entry.actor,
      verdict: toReviewerVerdict(entry.outcome),
      outcome: entry.outcome,
      stale: entry.stale,
      verdictLabel: resolveReviewerVerdictLabel(t, entry.outcome, entry.stale),
    });
  }

  return items;
}

export function buildSummaryMetaLabels(t: PullRequestTranslator): {
  readonly editorLabels: PullRequestMarkdownEditorLabels;
  readonly labelPickerLabels: PullRequestLabelPickerLabels;
} {
  return {
    editorLabels: {
      writeTab: t('writeTab'),
      previewTab: t('previewTab'),
      placeholder: t('commentPlaceholder'),
      emptyPreview: t('emptyPreview'),
      submit: t('save'),
      saving: t('saving'),
      cancel: t('cancel'),
    },
    labelPickerLabels: {
      trigger: t('changeLabels'),
      searchPlaceholder: t('searchLabelsPlaceholder'),
      empty: t('noLabels'),
      noMatch: t('labelPickerNoMatch'),
      disabledReason: t('labelPickerDisabledReason'),
      appliedAria: t('labelAppliedAria'),
    },
  };
}

export function resolveEmptyCommentsCopy(
  allCount: number,
  filteredCount: number,
  filteredOutCount: number,
  t: PullRequestTranslator,
): string | null {
  if (allCount === 0) {
    return t('noCommentsYet');
  }
  if (filteredCount > 0) {
    return null;
  }
  return filteredOutCount === 1
    ? t('onlyCommentHidden')
    : t('allCommentsHidden', { count: filteredOutCount });
}

export function buildSummaryCommentLabels(t: PullRequestTranslator): PullRequestCommentCardLabels {
  return {
    edit: t('edit'),
    delete: t('delete'),
    confirmDelete: t('confirmDelete'),
    writeTab: t('writeTab'),
    previewTab: t('previewTab'),
    save: t('save'),
    saving: t('saving'),
    cancel: t('cancel'),
    placeholder: t('commentPlaceholder'),
    emptyPreview: t('emptyPreview'),
    showFullComment: t('showFullComment'),
    showLess: t('showLess'),
    openOnHost: t('openCommentOnHost'),
    openProfile: t('openProfile'),
    edited: t('commentEdited'),
    outdated: t('outdatedBadge'),
  };
}

export function buildSummaryThreadLabels(
  t: PullRequestTranslator,
  commentLabels: PullRequestCommentCardLabels,
): PullRequestReviewThreadCardLabels {
  return {
    resolved: t('resolvedBadge'),
    outdated: t('outdatedBadge'),
    resolve: t('resolveThread'),
    unresolve: t('unresolveThread'),
    replyPlaceholder: t('replyPlaceholder'),
    replyAction: t('replyAction'),
    cancel: t('cancel'),
    writeTab: t('writeTab'),
    previewTab: t('previewTab'),
    emptyPreview: t('emptyPreview'),
    replyCount: (count: number) => t('replyCount', { count }),
    showMoreReplies: (count: number) => t('showMoreReplies', { count }),
    commentCard: commentLabels,
  };
}

export function buildTimelineLabels(t: PullRequestTranslator): PullRequestTimelineLabels {
  return {
    commented: t('timelineCommented'),
    reviewed: t('timelineReviewed'),
    resolved: t('resolvedBadge'),
    outdated: t('outdatedBadge'),
    overview: t('timelineOverview'),
    resolve: t('resolveThread'),
    unresolve: t('unresolveThread'),
    edit: t('edit'),
    writeTab: t('writeTab'),
    previewTab: t('previewTab'),
    save: t('save'),
    saving: t('saving'),
    cancel: t('cancel'),
    placeholder: t('commentPlaceholder'),
    emptyPreview: t('emptyPreview'),
    openOnHost: t('timelineOpenOnHost'),
    untitledCommit: t('timelineUntitledCommit'),
    formatCommentCount: (count) => t('timelineCommentsGrouped', { count }),
    formatAuthorCount: (count) => t('timelineAuthorsCount', { count }),
    formatReplyCount: (count) => t('replyCount', { count }),
  };
}

export function mapTimelineRowItems(
  detail: IPullRequestDetailModel,
  t: PullRequestTranslator,
  activeAccountLogin?: string,
): PullRequestTimelineRowItem[] {
  const viewerLower = activeAccountLogin?.toLowerCase();
  const isOwnLogin = (login?: string) =>
    Boolean(viewerLower && login?.toLowerCase() === viewerLower);

  return detail.timelineItems.map((entry): PullRequestTimelineRowItem => {
    switch (entry.kind) {
      case 'opened':
        return {
          kind: 'opened',
          id: entry.id,
          timestamp: entry.timestamp,
          actor: entry.authorLogin
            ? { login: entry.authorLogin, avatarUrl: entry.authorAvatarUrl }
            : undefined,
          label: t('timelineOpened'),
        };
      case 'commit':
        return {
          kind: 'commit',
          id: entry.id,
          timestamp: entry.timestamp,
          sha: entry.commit.sha,
          message: entry.commit.message,
          author: entry.commit.authorLogin ? { login: entry.commit.authorLogin } : undefined,
          authorLabel: entry.commit.authorLogin || entry.commit.authorName,
          htmlUrl: entry.commit.htmlUrl || undefined,
        };
      case 'comment_group':
        return {
          kind: 'comment_group',
          id: entry.id,
          timestamp: entry.timestamp,
          entries: entry.entries.map((item) =>
            item.kind === 'comment'
              ? {
                  id: item.id,
                  commentId: item.comment.id,
                  kind: 'comment',
                  actor: item.comment.author,
                  body: item.comment.body,
                  timestamp: item.timestamp,
                  htmlUrl: item.comment.htmlUrl || undefined,
                  canEdit: isOwnLogin(item.comment.author?.login),
                }
              : {
                  id: item.id,
                  kind: 'review',
                  actor: item.review.author,
                  body: item.review.body,
                  timestamp: item.timestamp,
                  htmlUrl: item.review.htmlUrl || undefined,
                  reviewStateLabel: translateReviewState(t, item.review.decision),
                },
          ),
        };
      case 'review_thread': {
        const [first, ...rest] = entry.reviewThread.comments;
        return {
          kind: 'review_thread',
          id: entry.id,
          timestamp: entry.timestamp,
          nativeRef: entry.reviewThread.nativeRef,
          path: entry.reviewThread.path,
          line: entry.reviewThread.line,
          isResolved: entry.reviewThread.isResolved,
          isOutdated: entry.reviewThread.isOutdated,
          root: {
            id: `tc:${first?.id ?? entry.id}`,
            kind: 'comment',
            actor: first?.author,
            body: first?.body ?? '',
            timestamp: first?.createdAt ?? entry.timestamp,
            htmlUrl: first?.htmlUrl || undefined,
          },
          replies: rest.map((reply) => ({
            id: `tc:${reply.id}`,
            kind: 'comment',
            actor: reply.author,
            body: reply.body,
            timestamp: reply.createdAt ?? '',
            htmlUrl: reply.htmlUrl || undefined,
          })),
        };
      }
      case 'review': {
        const outcome = normalizePullRequestReviewOutcome(entry.review.decision) ?? 'dismissed';
        return {
          kind: 'review',
          id: entry.id,
          timestamp: entry.timestamp,
          actor: entry.review.author,
          outcome,
          verdictLabel: translateReviewState(t, entry.review.decision),
          stale: entry.stale,
          staleLabel: entry.stale ? translateReviewOutcomeStaleLabel(t, outcome) : undefined,
          body: entry.review.body,
          htmlUrl: entry.review.htmlUrl || undefined,
        };
      }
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
