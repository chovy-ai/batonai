import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  GitHubAuthStatus,
  GitHubCheckJobLog,
  GitHubCheckRun,
  GitHubComment,
  GitHubLabel,
  GitHubPullRequest,
  GitHubPullRequestCommit,
  GitHubPullRequestFile,
  GitHubRepo,
  GitHubRepoRef,
  GitHubReview,
  GitHubReviewThread,
  GitHubUser,
  PullRequestChecksStatus,
  PullRequestCommentFilter,
  PullRequestDraftFilter,
  PullRequestInvolvementFilter,
  PullRequestLayoutPreferences,
  PullRequestListPreferences,
  PullRequestListStateFilter,
  PullRequestMergeMethod,
  PullRequestPendingCommentDraft,
  PullRequestRef,
  PullRequestReviewEvent,
  PullRequestReviewStatus,
  PullRequestSavedView,
  PullRequestSortMode,
  PullRequestStatus,
} from '@batonai/data-service';
import type { PullRequestChangeBreakdown } from '@batonai/ui/components';

export type {
  PullRequestChecksStatus,
  PullRequestDraftFilter,
  PullRequestInvolvementFilter,
  PullRequestListPreferences,
  PullRequestListStateFilter,
  PullRequestRef,
  PullRequestReviewStatus,
  PullRequestSavedView,
  PullRequestSortMode,
};

export type PullRequestEffectiveMenuValues = Pick<
  PullRequestListPreferences,
  'author' | 'checksStatus' | 'draft' | 'reviewStatus'
>;

export type PullRequestAvailability =
  | 'checking'
  | 'ready'
  | 'gh_missing'
  | 'unauthenticated'
  | 'no_repository';

export type PullRequestDetailTab = 'summary' | 'timeline' | 'code';

export type PullRequestDetailTimelineOrder = 'newest' | 'oldest';

export type PullRequestPrimaryControl =
  | 'resolve'
  | 'ready'
  | 'merge'
  | 'enable-auto-merge'
  | 'auto-merge-armed'
  | 'merged'
  | 'closed'
  | null;

export type PullRequestViewerReviewState = 'approve' | 'approved' | null;

export interface PullRequestBaseFreshness {
  readonly behindBy: number | null;
  readonly canUpdate: boolean;
}

export interface ResolvedGitHubRepository {
  readonly key: string;
  readonly repo: GitHubRepoRef;
  readonly fullName: string;
  readonly projectIds: readonly string[];
  readonly projectTitle: string;
  readonly iconDataUrl?: string;
}

export type PullRequestGroupKey = 'authored' | 'reviewRequested' | 'others';

export type PullRequestQuickAction = 'close' | 'merge' | 'ready' | 'reopen';

export interface PullRequestGroup {
  readonly id: PullRequestGroupKey;
  readonly label: string;
  readonly items: readonly GitHubPullRequest[];
}

export interface PullRequestAuthorFacet {
  readonly actor: GitHubUser;
  readonly count: number;
  readonly mergedCount: number;
}

export interface PullRequestLabelFacet extends GitHubLabel {
  readonly count: number;
}

export interface PullRequestPartialError {
  readonly repositoryKey: string;
  readonly fullName: string;
  readonly message: string;
}

export interface UnavailableProjectInfo {
  readonly id: string;
  readonly title: string;
  readonly path: string;
  readonly iconDataUrl?: string;
  readonly reason: string;
}

export interface PullRequestPanelTab {
  readonly id: string;
  readonly ref: PullRequestRef;
  readonly title: string;
  readonly fullName: string;
  readonly number: number;
  readonly status: PullRequestStatus;
  readonly isDraft: boolean;
}

export type PullRequestConversationItem =
  | {
      readonly kind: 'comment';
      readonly id: string;
      readonly timestamp: string;
      readonly comment: GitHubComment;
    }
  | {
      readonly kind: 'review_thread';
      readonly id: string;
      readonly timestamp: string;
      readonly reviewThread: GitHubReviewThread;
    }
  | {
      readonly kind: 'review';
      readonly id: string;
      readonly timestamp: string;
      readonly review: GitHubReview;
    };

export type PullRequestTimelineConversationEntry =
  | {
      readonly kind: 'comment';
      readonly id: string;
      readonly timestamp: string;
      readonly comment: GitHubComment;
    }
  | {
      readonly kind: 'review';
      readonly id: string;
      readonly timestamp: string;
      readonly review: GitHubReview;
    };

export type PullRequestTimelineItem =
  | {
      readonly kind: 'opened';
      readonly id: string;
      readonly timestamp: string;
      readonly authorLogin: string;
      readonly authorAvatarUrl?: string;
    }
  | {
      readonly kind: 'commit';
      readonly id: string;
      readonly timestamp: string;
      readonly commit: GitHubPullRequestCommit;
    }
  | {
      readonly kind: 'comment_group';
      readonly id: string;
      readonly timestamp: string;
      readonly entries: readonly PullRequestTimelineConversationEntry[];
    }
  | {
      readonly kind: 'review_thread';
      readonly id: string;
      readonly timestamp: string;
      readonly reviewThread: GitHubReviewThread;
    }
  | {
      readonly kind: 'review';
      readonly id: string;
      readonly timestamp: string;
      readonly review: GitHubReview;
      readonly stale: boolean;
    }
  | {
      readonly kind: 'merged';
      readonly id: string;
      readonly timestamp: string;
    }
  | {
      readonly kind: 'closed';
      readonly id: string;
      readonly timestamp: string;
    };

export interface PullRequestChecksSummary {
  readonly status: PullRequestChecksStatus;
  readonly total: number;
  readonly passed: number;
  readonly failed: number;
  readonly running: number;
  readonly pending: number;
  readonly actionRequired: number;
  readonly cancelled: number;
  readonly skipped: number;
  readonly neutral: number;
}

export interface PullRequestMergeActionState {
  readonly canMerge: boolean;
  readonly defaultMethod: PullRequestMergeMethod;
  readonly reason?: string;
}

export interface IPullRequestListModel {
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly loadingMore: boolean;
  readonly hasMore: boolean;
  readonly error?: string;
  readonly partialErrors: readonly PullRequestPartialError[];
  readonly lastLoadedAt?: number;
  readonly preferences: PullRequestListPreferences;
  readonly savedViews: readonly PullRequestSavedView[];
  readonly items: readonly GitHubPullRequest[];
  readonly repoLabels: Readonly<Record<string, readonly GitHubLabel[]>>;
  readonly rowChecks: Readonly<Record<string, readonly GitHubCheckRun[]>>;
  readonly loadingRowChecks: Readonly<Record<string, boolean>>;
  readonly closingKeys: readonly string[];
  readonly filteredItems: readonly GitHubPullRequest[];
  readonly groups: readonly PullRequestGroup[];
  readonly authorFacets: readonly PullRequestAuthorFacet[];
  readonly labelFacets: readonly PullRequestLabelFacet[];
  readonly availableAuthors: readonly string[];
  readonly availableLabels: readonly GitHubLabel[];
  readonly activeFilterCount: number;
  readonly effectiveMenuValues: PullRequestEffectiveMenuValues;
  readonly matchedElsewhereKeys: ReadonlySet<string>;
}

export interface PullRequestCommentActionResult {
  readonly commentPosted: boolean;
  readonly actionSucceeded: boolean;
}

export interface PullRequestReviewerOutcomeInfo {
  readonly key: string;
  readonly login: string;
  readonly actor?: GitHubUser;
  readonly outcome: 'approved' | 'changes-requested';
  readonly timestamp: number;
  readonly stale: boolean;
}

export interface IPullRequestDetailModel {
  readonly prKey: string;
  readonly ref: PullRequestRef;
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly activityLoading: boolean;
  readonly activityError?: string;
  readonly commentsTruncated: boolean;
  readonly error?: string;
  readonly pullRequest?: GitHubPullRequest;
  readonly repoInfo?: GitHubRepo;
  readonly repoLabels: readonly GitHubLabel[];
  readonly commits: readonly GitHubPullRequestCommit[];
  readonly files: readonly GitHubPullRequestFile[];
  readonly unifiedDiff: string;
  readonly diffTruncated: boolean;
  readonly checksStatus: PullRequestChecksStatus;
  readonly checks: readonly GitHubCheckRun[];
  readonly reviews: readonly GitHubReview[];
  readonly reviewThreads: readonly GitHubReviewThread[];
  readonly comments: readonly GitHubComment[];
  readonly jobLogs: Readonly<Record<number, GitHubCheckJobLog>>;
  readonly loadingJobLogId?: number;
  readonly activeTab: PullRequestDetailTab;
  readonly timelineOrder: PullRequestDetailTimelineOrder;
  readonly seenHeadSha?: string;
  readonly unseenHeadSha?: string;
  readonly pendingEvent: PullRequestReviewEvent;
  readonly reviewDraftBody: string;
  readonly commentDraftBody: string;
  readonly pendingComments: readonly PullRequestPendingCommentDraft[];
  readonly viewedPaths: readonly string[];
  readonly busyAction?: string;
  readonly actionError?: string;
  readonly descriptionBody: string;
  readonly descriptionSaving: boolean;
  readonly openReviewNonce: number;
  readonly allConversationItems: readonly PullRequestConversationItem[];
  readonly conversationItems: readonly PullRequestConversationItem[];
  readonly totalCommentCount: number;
  readonly filteredOutCommentCount: number;
  readonly reviewerOutcomes: readonly PullRequestReviewerOutcomeInfo[];
  readonly timelineItems: readonly PullRequestTimelineItem[];
  readonly checksSummary: PullRequestChecksSummary;
  readonly mergeActionState: PullRequestMergeActionState;
  readonly primaryControl: PullRequestPrimaryControl;
  readonly viewerReview: PullRequestViewerReviewState;
  readonly canEditTitle: boolean;
  readonly canEditDescription: boolean;
  readonly canEditLabels: boolean;
  readonly baseFreshness: PullRequestBaseFreshness | null;
  readonly approvalCount: number;
  readonly hasPendingReviewDraft: boolean;
  readonly changeBreakdown: PullRequestChangeBreakdown;
  readonly viewedCount: number;
}

export interface IPullRequestModel {
  readonly availability: PullRequestAvailability;
  readonly authStatus?: GitHubAuthStatus;
  readonly activeAccountLogin?: string;
  readonly repositories: readonly ResolvedGitHubRepository[];
  readonly unavailableProjects: readonly UnavailableProjectInfo[];
  readonly failedProjectPaths: readonly string[];
  readonly list: IPullRequestListModel;
  readonly selectedRef?: PullRequestRef;
  readonly activeTabId: string | null;
  readonly openTabs: readonly PullRequestPanelTab[];
  readonly rightPanelOpen: boolean;
  readonly rightPanelMaximized: boolean;
  readonly activeDetail?: IPullRequestDetailModel;
  readonly layout: PullRequestLayoutPreferences;
  readonly visible: boolean;
}

/**
 * Owns GitHub pull-request availability, multi-repository list state, active PR detail caches, checks polling, and review/merge mutations.
 * Constructor performs no IO; callers trigger activation and commands explicitly. Request failures surface in model error fields rather than throwing uncaught errors.
 */
export interface IPullRequestService extends BrandedService {
  readonly model: IPullRequestModel;
  activate(initialRef?: PullRequestRef): Promise<void>;
  deactivate(): void;
  recheckAvailability(): Promise<void>;
  refreshList(): Promise<void>;
  loadMore(): Promise<void>;
  setListFilters(patch: Partial<PullRequestListPreferences>): void;
  applyFiltersFromMenu(patch: Partial<PullRequestListPreferences>): void;
  resetListFilters(): void;
  setSearchQuery(query: string): void;
  setSort(sort: PullRequestSortMode): void;
  saveSavedViews(views: readonly PullRequestSavedView[]): void;
  openPullRequestUrl(raw: string): Promise<PullRequestRef | undefined>;
  prefetchPullRequest(ref: PullRequestRef): void;
  loadRowChecks(ref: PullRequestRef): Promise<readonly GitHubCheckRun[]>;
  runQuickAction(ref: PullRequestRef, action: PullRequestQuickAction): Promise<boolean>;
  closePullRequestsBatch(refs: readonly PullRequestRef[]): Promise<void>;
  selectPullRequest(ref: PullRequestRef): Promise<void>;
  clearSelection(): void;
  openRightPanel(): void;
  closeRightPanel(): void;
  toggleRightPanel(): void;
  toggleRightPanelMaximized(): void;
  activateTab(tabId: string): Promise<void>;
  closeTab(tabId: string): void;
  closeOtherTabs(tabId: string): void;
  closeTabsToRight(tabId: string): void;
  closeAllTabs(): void;
  moveTab(sourceId: string, targetId: string, edge: 'left' | 'right'): void;
  updateLayout(patch: Partial<PullRequestLayoutPreferences>): void;
  setCommentFilter(filter: PullRequestCommentFilter): void;
  setActiveTab(tab: PullRequestDetailTab): void;
  setTimelineOrder(order: PullRequestDetailTimelineOrder): void;
  acknowledgeNewCommits(): Promise<void>;
  refreshDetail(): Promise<void>;
  updateTitle(title: string): Promise<boolean>;
  updateBody(body: string): Promise<boolean>;
  toggleDescriptionTask(taskIndex: number, checked: boolean): Promise<boolean>;
  setBaseBranch(baseBranch: string): Promise<boolean>;
  setLabels(labels: readonly string[]): Promise<boolean>;
  merge(method: PullRequestMergeMethod, deleteBranch: boolean): Promise<boolean>;
  setDraft(draft: boolean): Promise<boolean>;
  close(): Promise<boolean>;
  reopen(): Promise<boolean>;
  updateBranch(): Promise<boolean>;
  setAutoMerge(enabled: boolean, method?: PullRequestMergeMethod): Promise<boolean>;
  rerunChecks(failedOnly: boolean): Promise<boolean>;
  readJobLog(jobId: number): Promise<GitHubCheckJobLog | undefined>;
  createComment(body: string): Promise<boolean>;
  commentAndClose(body: string): Promise<PullRequestCommentActionResult>;
  commentAndReopen(body: string): Promise<PullRequestCommentActionResult>;
  updateComment(commentId: number, body: string): Promise<boolean>;
  deleteComment(commentId: number): Promise<boolean>;
  replyToReviewThread(threadNativeRef: string, body: string): Promise<boolean>;
  setReviewThreadResolved(threadNativeRef: string, resolved: boolean): Promise<boolean>;
  addPendingComment(path: string, line: number, side: 'LEFT' | 'RIGHT', body: string): void;
  updatePendingComment(commentId: string, body: string): void;
  removePendingComment(commentId: string): void;
  clearPendingComments(): void;
  requestOpenReviewComposer(): void;
  setReviewDraftEvent(event: PullRequestReviewEvent): void;
  setReviewDraftBody(body: string): void;
  setCommentDraftBody(body: string): void;
  submitReview(event: PullRequestReviewEvent, body: string): Promise<boolean>;
  setFileViewed(path: string, viewed: boolean): void;
}

export const IPullRequestService = createServiceId<IPullRequestService>()('pullRequestService');
