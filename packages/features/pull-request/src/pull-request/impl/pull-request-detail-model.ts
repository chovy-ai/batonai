import type {
  GitHubCheckJobLog,
  GitHubCheckRun,
  GitHubComment,
  GitHubLabel,
  GitHubPullRequest,
  GitHubPullRequestCommit,
  GitHubPullRequestFile,
  GitHubRepo,
  GitHubReview,
  GitHubReviewThread,
  PullRequestChecksStatus,
  PullRequestCommentFilter,
  PullRequestPendingCommentDraft,
  PullRequestRef,
  PullRequestReviewEvent,
} from '@batonai/data-service';
import { type PullRequestChangeBreakdown, summarizeChangedFiles } from '@batonai/ui/components';
import { makeAutoObservable, observable } from 'mobx';
import type {
  IPullRequestDetailModel,
  PullRequestBaseFreshness,
  PullRequestChecksSummary,
  PullRequestConversationItem,
  PullRequestDetailTab,
  PullRequestDetailTimelineOrder,
  PullRequestMergeActionState,
  PullRequestPrimaryControl,
  PullRequestTimelineItem,
  PullRequestViewerReviewState,
} from '../pull-request.interface';
import {
  buildConversationItems,
  buildTimelineItems,
  canEditPullRequestTitle,
  countLatestApprovals,
  deriveBaseFreshness,
  deriveMergeActionState,
  resolvePullRequestPrimaryControl,
  resolvePullRequestViewerReview,
  resolveUnseenHeadSha,
  summarizeChecks,
} from './pull-request-detail-logic';

export class PullRequestDetailModel implements IPullRequestDetailModel {
  readonly prKey: string;
  readonly ref: PullRequestRef;
  loading = false;
  refreshing = false;
  error?: string = undefined;
  pullRequest?: GitHubPullRequest = undefined;
  repoInfo?: GitHubRepo = undefined;
  repoLabels: GitHubLabel[] = [];
  commits: GitHubPullRequestCommit[] = [];
  files: GitHubPullRequestFile[] = [];
  unifiedDiff = '';
  diffTruncated = false;
  checksStatus: PullRequestChecksStatus = 'none';
  checks: GitHubCheckRun[] = [];
  reviews: GitHubReview[] = [];
  reviewThreads: GitHubReviewThread[] = [];
  comments: GitHubComment[] = [];
  jobLogs: Record<number, GitHubCheckJobLog> = {};
  loadingJobLogId?: number = undefined;
  activeTab: PullRequestDetailTab = 'summary';
  timelineOrder: PullRequestDetailTimelineOrder = 'newest';
  seenHeadSha?: string = undefined;
  commentFilter: PullRequestCommentFilter = 'all';
  pendingEvent: PullRequestReviewEvent = 'comment';
  reviewDraftBody = '';
  commentDraftBody = '';
  pendingComments: PullRequestPendingCommentDraft[] = [];
  viewedPaths: string[] = [];
  busyAction?: string = undefined;
  actionError?: string = undefined;

  constructor(
    prKey: string,
    ref: PullRequestRef,
    private readonly getViewerLogin: () => string | undefined = () => undefined,
  ) {
    this.prKey = prKey;
    this.ref = ref;
    makeAutoObservable(this, {
      pullRequest: observable.ref,
      repoInfo: observable.ref,
      repoLabels: observable.ref,
      commits: observable.ref,
      files: observable.ref,
      checks: observable.ref,
      reviews: observable.ref,
      reviewThreads: observable.ref,
      comments: observable.ref,
      jobLogs: observable.shallow,
      pendingComments: observable.ref,
      viewedPaths: observable.ref,
    });
  }

  get conversationItems(): readonly PullRequestConversationItem[] {
    return buildConversationItems(
      this.comments,
      this.reviewThreads,
      this.reviews,
      this.commentFilter,
    );
  }

  get timelineItems(): readonly PullRequestTimelineItem[] {
    return buildTimelineItems(this.pullRequest, this.commits, this.comments, this.reviews);
  }

  get checksSummary(): PullRequestChecksSummary {
    return summarizeChecks(this.checksStatus, this.checks);
  }

  get mergeActionState(): PullRequestMergeActionState {
    return deriveMergeActionState(this.pullRequest);
  }

  get unseenHeadSha(): string | undefined {
    return resolveUnseenHeadSha(this.seenHeadSha, this.pullRequest?.headSha);
  }

  get primaryControl(): PullRequestPrimaryControl {
    return resolvePullRequestPrimaryControl({
      pr: this.pullRequest,
      repoInfo: this.repoInfo,
      checksSummary: this.checksSummary,
      viewerLogin: this.getViewerLogin(),
    });
  }

  get viewerReview(): PullRequestViewerReviewState {
    return resolvePullRequestViewerReview({
      pr: this.pullRequest,
      viewerLogin: this.getViewerLogin(),
      reviews: this.reviews,
      commits: this.commits,
    });
  }

  get canEditTitle(): boolean {
    return canEditPullRequestTitle(this.pullRequest, this.repoInfo, this.getViewerLogin());
  }

  get baseFreshness(): PullRequestBaseFreshness | null {
    return deriveBaseFreshness(this.pullRequest, this.repoInfo);
  }

  get approvalCount(): number {
    return countLatestApprovals(this.reviews, this.commits);
  }

  get hasPendingReviewDraft(): boolean {
    return this.pendingComments.length > 0 || this.reviewDraftBody.trim().length > 0;
  }

  get changeBreakdown(): PullRequestChangeBreakdown {
    return summarizeChangedFiles(
      this.files.map((file) => ({
        path: file.filename,
        additions: file.additions,
        deletions: file.deletions,
      })),
    );
  }

  get viewedCount(): number {
    const filePaths = new Set(this.files.map((file) => file.filename));
    return this.viewedPaths.filter((path) => filePaths.has(path)).length;
  }
}
