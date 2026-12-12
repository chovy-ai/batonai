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
  PullRequestChecksSummary,
  PullRequestConversationItem,
  PullRequestDetailTab,
  PullRequestMergeActionState,
  PullRequestTimelineItem,
} from '../pull-request.interface';
import {
  buildConversationItems,
  buildTimelineItems,
  deriveMergeActionState,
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
  commentFilter: PullRequestCommentFilter = 'all';
  pendingEvent: PullRequestReviewEvent = 'comment';
  reviewDraftBody = '';
  commentDraftBody = '';
  pendingComments: PullRequestPendingCommentDraft[] = [];
  viewedPaths: string[] = [];
  busyAction?: string = undefined;
  actionError?: string = undefined;

  constructor(prKey: string, ref: PullRequestRef) {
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
