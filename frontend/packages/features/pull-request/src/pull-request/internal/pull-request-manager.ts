import { Disposable } from '@batonai/bedrock/dispose';
import {
  type GitHubCheckJobLog,
  type GitHubReviewThread,
  IGithubPullRequestDataService,
  IGithubRepoDataService,
  IPullRequestPresentationDataService,
  type PullRequestCommentFilter,
  type PullRequestMergeMethod,
  type PullRequestPendingCommentDraft,
  type PullRequestRef,
  type PullRequestReviewEvent,
} from '@batonai/data-service';
import { toggleMarkdownTaskItem } from '@batonai/ui/components';
import { runInAction } from 'mobx';
import type {
  PullRequestCommentActionResult,
  PullRequestDetailTab,
  PullRequestDetailTimelineOrder,
} from '../contract/pull-request.interface';
import { seenPullRequestHead } from './pull-request-detail-logic';
import { PullRequestDetailModel } from './pull-request-detail-model';
import { formatPullRequestKey, formatRepoKey } from './pull-request-keys';
import type { PullRequestListManager } from './pull-request-list-manager';
import type { PullRequestModel } from './pull-request-model';

const CHECKS_POLL_INTERVAL_MS = 15_000;
const MAX_CACHED_DETAILS = 20;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class PullRequestManager extends Disposable {
  static readonly deps = [
    IGithubPullRequestDataService,
    IGithubRepoDataService,
    IPullRequestPresentationDataService,
  ] as const;

  private readonly cache = new Map<string, PullRequestDetailModel>();
  private checksTimer?: ReturnType<typeof setInterval>;
  private disposed = false;

  constructor(
    private readonly rootModel: PullRequestModel,
    private readonly listManager: PullRequestListManager,
    private readonly prData: IGithubPullRequestDataService,
    private readonly repoData: IGithubRepoDataService,
    private readonly presentationData: IPullRequestPresentationDataService,
  ) {
    super();
  }

  override dispose(): void {
    this.disposed = true;
    this.stopChecksPolling();
    super.dispose();
  }

  syncVisibility(visible: boolean): void {
    if (!visible) {
      this.stopChecksPolling();
      return;
    }
    this.scheduleChecksPollingIfNeeded();
  }

  syncCommentFilter(filter: PullRequestCommentFilter): void {
    for (const detail of this.cache.values()) {
      runInAction(() => {
        detail.commentFilter = filter;
      });
    }
  }

  async open(ref: PullRequestRef): Promise<void> {
    const key = formatPullRequestKey(ref);
    let detail = this.cache.get(key);
    if (!detail) {
      detail = new PullRequestDetailModel(key, ref, () => this.rootModel.activeAccountLogin);
      this.restorePersistedDrafts(detail);
      const commentFilter = this.rootModel.layout.commentFilter;
      const targetDetail = detail;
      runInAction(() => {
        targetDetail.commentFilter = commentFilter;
      });
      this.cache.set(key, detail);
      if (this.cache.size > MAX_CACHED_DETAILS) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey && oldestKey !== key) {
          this.cache.delete(oldestKey);
        }
      }
    }

    runInAction(() => {
      this.rootModel.selectedRef = ref;
      this.rootModel.activeDetailModel = detail;
    });

    await this.loadDetail(detail, Boolean(detail.pullRequest));
  }

  clearSelection(): void {
    this.stopChecksPolling();
    runInAction(() => {
      this.rootModel.selectedRef = undefined;
      this.rootModel.activeDetailModel = undefined;
    });
  }

  setActiveTab(tab: PullRequestDetailTab): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.activeTab = tab;
    });
  }

  setTimelineOrder(order: PullRequestDetailTimelineOrder): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.timelineOrder = order;
    });
  }

  async acknowledgeNewCommits(): Promise<void> {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    await this.loadDetail(detail, true);
    runInAction(() => {
      if (detail.pullRequest?.headSha) {
        detail.seenHeadSha = detail.pullRequest.headSha;
      }
    });
  }

  async refreshActive(): Promise<void> {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    await this.loadDetail(detail, true);
  }

  async updateTitle(title: string): Promise<boolean> {
    return this.runMutation('update_title', async (detail) => {
      const updated = await this.prData.update(detail.ref, { title });
      this.applyUpdatedPullRequest(detail, updated);
    });
  }

  async updateBody(body: string): Promise<boolean> {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return false;
    }
    const previousDraft = detail.descriptionDraft;
    runInAction(() => {
      detail.descriptionDraft = body;
      detail.descriptionSavesInFlight += 1;
      detail.actionError = undefined;
    });
    try {
      const updated = await this.prData.update(detail.ref, { body });
      runInAction(() => {
        detail.descriptionSavesInFlight = Math.max(0, detail.descriptionSavesInFlight - 1);
        detail.pullRequest = updated;
        if (detail.descriptionSavesInFlight === 0) {
          detail.descriptionDraft = undefined;
        }
      });
      this.listManager.upsertItem(updated);
      return true;
    } catch (error) {
      runInAction(() => {
        detail.descriptionSavesInFlight = Math.max(0, detail.descriptionSavesInFlight - 1);
        if (detail.descriptionSavesInFlight === 0) {
          detail.descriptionDraft = previousDraft;
        }
        detail.actionError = errorMessage(error);
      });
      return false;
    }
  }

  async toggleDescriptionTask(taskIndex: number, checked: boolean): Promise<boolean> {
    const detail = this.rootModel.activeDetailModel;
    if (!detail?.pullRequest) {
      return false;
    }
    const currentBody = detail.descriptionBody;
    const nextBody = toggleMarkdownTaskItem(currentBody, taskIndex, checked);
    if (nextBody === currentBody) {
      return false;
    }
    return this.updateBody(nextBody);
  }

  async setBaseBranch(baseBranch: string): Promise<boolean> {
    return this.runMutation('set_base_branch', async (detail) => {
      const updated = await this.prData.update(detail.ref, { baseBranch });
      this.applyUpdatedPullRequest(detail, updated);
    });
  }

  async setLabels(labels: readonly string[]): Promise<boolean> {
    return this.runMutation('set_labels', async (detail) => {
      const updatedLabels = await this.prData.setLabels(detail.ref, labels);
      runInAction(() => {
        if (detail.pullRequest) {
          detail.pullRequest = { ...detail.pullRequest, labels: [...updatedLabels] };
          this.listManager.upsertItem(detail.pullRequest);
        }
      });
    });
  }

  async merge(method: PullRequestMergeMethod, deleteBranch: boolean): Promise<boolean> {
    return this.runMutation('merge', async (detail) => {
      await this.prData.merge(detail.ref, {
        method,
        expectedHeadSha: detail.seenHeadSha ?? detail.pullRequest?.headSha,
        deleteBranch,
      });
      await this.loadDetail(detail, true);
      runInAction(() => {
        if (detail.pullRequest?.headSha) {
          detail.seenHeadSha = detail.pullRequest.headSha;
        }
      });
    });
  }

  async setDraft(draft: boolean): Promise<boolean> {
    return this.runMutation('set_draft', async (detail) => {
      const updated = await this.prData.setDraft(detail.ref, draft);
      this.applyUpdatedPullRequest(detail, updated);
    });
  }

  async close(): Promise<boolean> {
    return this.runMutation('close', async (detail) => {
      const updated = await this.prData.close(detail.ref);
      this.applyUpdatedPullRequest(detail, updated);
    });
  }

  async reopen(): Promise<boolean> {
    return this.runMutation('reopen', async (detail) => {
      const updated = await this.prData.reopen(detail.ref);
      this.applyUpdatedPullRequest(detail, updated);
    });
  }

  async updateBranch(): Promise<boolean> {
    return this.runMutation('update_branch', async (detail) => {
      await this.prData.updateBranch(detail.ref, detail.seenHeadSha ?? detail.pullRequest?.headSha);
      await this.loadDetail(detail, true);
      runInAction(() => {
        if (detail.pullRequest?.headSha) {
          detail.seenHeadSha = detail.pullRequest.headSha;
        }
      });
    });
  }

  async setAutoMerge(enabled: boolean, method?: PullRequestMergeMethod): Promise<boolean> {
    return this.runMutation('set_auto_merge', async (detail) => {
      const updated = await this.prData.setAutoMerge(detail.ref, { enabled, method });
      this.applyUpdatedPullRequest(detail, updated);
    });
  }

  async rerunChecks(failedOnly: boolean): Promise<boolean> {
    return this.runMutation('rerun_checks', async (detail) => {
      const workflowRunIds = new Set<number>();
      const suiteIds = new Set<number>();
      for (const check of detail.checks) {
        if (check.workflowRunId && check.workflowRunId > 0) {
          workflowRunIds.add(check.workflowRunId);
        } else if (check.checkSuiteId > 0) {
          suiteIds.add(check.checkSuiteId);
        }
      }
      if (workflowRunIds.size > 0) {
        await Promise.all(
          [...workflowRunIds].map((workflowRunId) =>
            this.prData.rerunChecks(detail.ref.repo, { workflowRunId, failedOnly }),
          ),
        );
      } else if (suiteIds.size > 0) {
        await Promise.all(
          [...suiteIds].map((checkSuiteId) =>
            this.prData.rerunChecks(detail.ref.repo, { checkSuiteId, failedOnly }),
          ),
        );
      } else {
        await this.prData.rerunChecks(detail.ref.repo, { failedOnly });
      }
      await this.refreshChecks(detail);
    });
  }

  async readJobLog(jobId: number): Promise<GitHubCheckJobLog | undefined> {
    const detail = this.rootModel.activeDetailModel;
    if (!detail || jobId <= 0) {
      return undefined;
    }
    const existing = detail.jobLogs[jobId];
    if (existing) {
      return existing;
    }
    runInAction(() => {
      detail.loadingJobLogId = jobId;
      detail.actionError = undefined;
    });
    try {
      const log = await this.prData.getJobLog(detail.ref.repo, jobId);
      runInAction(() => {
        detail.jobLogs = { ...detail.jobLogs, [jobId]: log };
        detail.loadingJobLogId = undefined;
      });
      return log;
    } catch (error) {
      runInAction(() => {
        detail.loadingJobLogId = undefined;
        detail.actionError = errorMessage(error);
      });
      return undefined;
    }
  }

  async createComment(body: string): Promise<boolean> {
    return this.runMutation('create_comment', async (detail) => {
      await this.prData.createComment(detail.ref, body);
      runInAction(() => {
        detail.commentDraftBody = '';
      });
      this.persistPendingReview(detail);
      const page = await this.prData.listComments(detail.ref, { page: 1, perPage: 100 });
      runInAction(() => {
        detail.comments = [...page.comments];
        detail.commentsTruncated = page.pageInfo.hasNextPage;
      });
    });
  }

  async commentAndClose(body: string): Promise<PullRequestCommentActionResult> {
    const commentPosted = await this.createComment(body);
    if (!commentPosted) {
      return { commentPosted: false, actionSucceeded: false };
    }
    const actionSucceeded = await this.close();
    return { commentPosted: true, actionSucceeded };
  }

  async commentAndReopen(body: string): Promise<PullRequestCommentActionResult> {
    const commentPosted = await this.createComment(body);
    if (!commentPosted) {
      return { commentPosted: false, actionSucceeded: false };
    }
    const actionSucceeded = await this.reopen();
    return { commentPosted: true, actionSucceeded };
  }

  async updateComment(commentId: number, body: string): Promise<boolean> {
    return this.runMutation('update_comment', async (detail) => {
      const updated = await this.prData.updateComment(detail.ref.repo, commentId, body);
      runInAction(() => {
        detail.comments = detail.comments.map((item) => (item.id === commentId ? updated : item));
      });
    });
  }

  async deleteComment(commentId: number): Promise<boolean> {
    return this.runMutation('delete_comment', async (detail) => {
      await this.prData.deleteComment(detail.ref.repo, commentId);
      runInAction(() => {
        detail.comments = detail.comments.filter((item) => item.id !== commentId);
      });
    });
  }

  async replyToReviewThread(threadNativeRef: string, body: string): Promise<boolean> {
    return this.runMutation('reply_review_thread', async (detail) => {
      await this.prData.replyToReviewThread(detail.ref, threadNativeRef, body);
      const threads = await this.fetchAllReviewThreads(detail.ref);
      runInAction(() => {
        detail.reviewThreads = threads;
      });
    });
  }

  async setReviewThreadResolved(threadNativeRef: string, resolved: boolean): Promise<boolean> {
    return this.runMutation('resolve_review_thread', async (detail) => {
      const updated = await this.prData.setReviewThreadResolved(
        detail.ref.repo,
        threadNativeRef,
        resolved,
      );
      runInAction(() => {
        detail.reviewThreads = detail.reviewThreads.map((thread) =>
          thread.nativeRef === threadNativeRef ? updated : thread,
        );
      });
    });
  }

  addPendingComment(path: string, line: number, side: 'LEFT' | 'RIGHT', body: string): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail || !body.trim()) {
      return;
    }
    const draft: PullRequestPendingCommentDraft = {
      id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      path,
      line,
      side,
      body: body.trim(),
      createdAt: new Date().toISOString(),
    };
    runInAction(() => {
      detail.pendingComments = [...detail.pendingComments, draft];
    });
    this.persistPendingReview(detail);
  }

  updatePendingComment(commentId: string, body: string): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.pendingComments = detail.pendingComments.map((item) =>
        item.id === commentId ? { ...item, body } : item,
      );
    });
    this.persistPendingReview(detail);
  }

  removePendingComment(commentId: string): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.pendingComments = detail.pendingComments.filter((item) => item.id !== commentId);
    });
    this.persistPendingReview(detail);
  }

  clearPendingComments(): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.pendingComments = [];
    });
    this.persistPendingReview(detail);
  }

  requestOpenReviewComposer(): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.openReviewNonce += 1;
    });
  }

  setReviewDraftEvent(event: PullRequestReviewEvent): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.pendingEvent = event;
    });
    this.persistPendingReview(detail);
  }

  setReviewDraftBody(body: string): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.reviewDraftBody = body;
    });
    this.persistPendingReview(detail);
  }

  setCommentDraftBody(body: string): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    runInAction(() => {
      detail.commentDraftBody = body;
    });
    this.persistPendingReview(detail);
  }

  async submitReview(event: PullRequestReviewEvent, body: string): Promise<boolean> {
    return this.runMutation('submit_review', async (detail) => {
      await this.prData.submitReview(detail.ref, {
        event,
        body,
        commitSha: detail.seenHeadSha ?? detail.pullRequest?.headSha,
        comments: detail.pendingComments.map((comment) => ({
          path: comment.path,
          line: comment.line,
          side: comment.side,
          body: comment.body,
        })),
      });
      runInAction(() => {
        detail.pendingComments = [];
        detail.reviewDraftBody = '';
        detail.pendingEvent = 'comment';
      });
      this.presentationData.clearPendingReview(detail.prKey);
      const [pr, reviewsPage, threads] = await Promise.all([
        this.prData.get(detail.ref),
        this.prData.listReviews(detail.ref, { page: 1, perPage: 100 }),
        this.fetchAllReviewThreads(detail.ref),
      ]);
      runInAction(() => {
        detail.pullRequest = pr;
        detail.reviews = [...reviewsPage.reviews];
        detail.reviewThreads = threads;
      });
      this.listManager.upsertItem(pr);
    });
  }

  setFileViewed(path: string, viewed: boolean): void {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return;
    }
    const next = viewed
      ? detail.viewedPaths.includes(path)
        ? detail.viewedPaths
        : [...detail.viewedPaths, path]
      : detail.viewedPaths.filter((item) => item !== path);
    runInAction(() => {
      detail.viewedPaths = next;
    });
    const headSha = detail.pullRequest?.headSha ?? '';
    if (headSha) {
      try {
        this.presentationData.saveViewedFiles(detail.prKey, { headSha, paths: next });
      } catch {
        // Ignore storage persistence errors.
      }
    }
    void this.prData.setFilesViewed(detail.ref, [{ path, viewed }]).catch(() => {
      // Keep local viewed state when remote GitHub sync is unavailable.
    });
  }

  private async runMutation(
    actionName: string,
    executor: (detail: PullRequestDetailModel) => Promise<void>,
  ): Promise<boolean> {
    const detail = this.rootModel.activeDetailModel;
    if (!detail) {
      return false;
    }
    runInAction(() => {
      detail.busyAction = actionName;
      detail.actionError = undefined;
    });
    try {
      await executor(detail);
      runInAction(() => {
        detail.busyAction = undefined;
      });
      return true;
    } catch (error) {
      runInAction(() => {
        detail.busyAction = undefined;
        detail.actionError = errorMessage(error);
      });
      return false;
    }
  }

  private applyUpdatedPullRequest(
    detail: PullRequestDetailModel,
    updated: import('@batonai/data-service').GitHubPullRequest,
  ): void {
    runInAction(() => {
      detail.pullRequest = updated;
    });
    this.listManager.upsertItem(updated);
  }

  private async loadDetail(detail: PullRequestDetailModel, isRefresh: boolean): Promise<void> {
    const hasActivityData =
      detail.commits.length > 0 ||
      detail.reviews.length > 0 ||
      detail.reviewThreads.length > 0 ||
      detail.comments.length > 0;
    runInAction(() => {
      detail.loading = !isRefresh;
      detail.refreshing = isRefresh;
      detail.activityLoading = !hasActivityData;
      detail.activityError = undefined;
      detail.error = undefined;
    });

    try {
      const [
        pr,
        repoRes,
        labelsRes,
        commitsRes,
        filesRes,
        checksRes,
        reviewsRes,
        threadsRes,
        commentsRes,
        viewedRes,
      ] = await Promise.allSettled([
        this.prData.get(detail.ref),
        this.repoData.get(detail.ref.repo),
        this.repoData.listLabels(detail.ref.repo, { page: 1, perPage: 100 }),
        this.prData.listCommits(detail.ref, { page: 1, perPage: 100 }),
        this.prData.listFiles(detail.ref, { page: 1, perPage: 100 }),
        this.prData.listChecks(detail.ref),
        this.prData.listReviews(detail.ref, { page: 1, perPage: 100 }),
        this.fetchAllReviewThreads(detail.ref),
        this.prData.listComments(detail.ref, { page: 1, perPage: 100 }),
        this.prData.listViewedFiles(detail.ref, '', 100),
      ]);

      if (this.disposed) {
        return;
      }

      if (pr.status === 'rejected') {
        runInAction(() => {
          detail.error = errorMessage(pr.reason);
          detail.loading = false;
          detail.refreshing = false;
          detail.activityLoading = false;
        });
        return;
      }

      const files = filesRes.status === 'fulfilled' ? [...filesRes.value.files] : detail.files;
      let unifiedDiff = detail.unifiedDiff;
      let diffTruncated = detail.diffTruncated;
      const missingPatches = files.some((file) => !file.patch);
      if (missingPatches && files.length > 0) {
        try {
          const diffData = await this.prData.getDiff(detail.ref);
          unifiedDiff = diffData.diff;
          diffTruncated = diffData.truncated;
        } catch {
          // Keep per-file patches when unified diff fallback fails.
        }
      }

      const repoKey = formatRepoKey(detail.ref.repo);
      const cachedLabels = this.rootModel.list.repoLabels[repoKey] ?? [];
      const viewed =
        viewedRes.status === 'fulfilled'
          ? viewedRes.value.files
              .filter((file) => file.viewedState === 'viewed')
              .map((file) => file.path)
          : this.readViewedPathsForSha(detail.prKey, pr.value.headSha);

      const activityRejections = [commitsRes, reviewsRes, threadsRes, commentsRes].filter(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      );
      const activityError =
        activityRejections.length > 0 ? errorMessage(activityRejections[0]?.reason) : undefined;
      const commentsTruncated =
        (commentsRes.status === 'fulfilled' && commentsRes.value.pageInfo.hasNextPage) ||
        (reviewsRes.status === 'fulfilled' && reviewsRes.value.pageInfo.hasNextPage);

      runInAction(() => {
        detail.pullRequest = pr.value;
        detail.seenHeadSha = seenPullRequestHead(detail.seenHeadSha, pr.value.headSha);
        if (repoRes.status === 'fulfilled') {
          detail.repoInfo = repoRes.value;
        }
        detail.repoLabels =
          labelsRes.status === 'fulfilled' ? [...labelsRes.value.labels] : [...cachedLabels];
        if (commitsRes.status === 'fulfilled') {
          detail.commits = [...commitsRes.value.commits];
        }
        detail.files = files;
        detail.unifiedDiff = unifiedDiff;
        detail.diffTruncated = diffTruncated;
        if (checksRes.status === 'fulfilled') {
          detail.checksStatus = checksRes.value.checksStatus;
          detail.checks = [...checksRes.value.checks];
        } else {
          detail.checksStatus = pr.value.checksStatus;
        }
        if (reviewsRes.status === 'fulfilled') {
          detail.reviews = [...reviewsRes.value.reviews];
        }
        if (threadsRes.status === 'fulfilled') {
          detail.reviewThreads = threadsRes.value;
        }
        if (commentsRes.status === 'fulfilled') {
          detail.comments = [...commentsRes.value.comments];
        }
        detail.commentsTruncated = commentsTruncated;
        detail.activityError = activityError;
        detail.activityLoading = false;
        detail.viewedPaths = viewed;
        detail.loading = false;
        detail.refreshing = false;
      });

      this.listManager.upsertItem(pr.value);
      this.scheduleChecksPollingIfNeeded();
    } catch (error) {
      if (this.disposed) {
        return;
      }
      runInAction(() => {
        detail.error = errorMessage(error);
        detail.loading = false;
        detail.refreshing = false;
        detail.activityLoading = false;
      });
    }
  }

  private async fetchAllReviewThreads(ref: PullRequestRef): Promise<GitHubReviewThread[]> {
    const all: GitHubReviewThread[] = [];
    let cursor = '';
    for (let pageIndex = 0; pageIndex < 10; pageIndex += 1) {
      const page = await this.prData.listReviewThreads(ref, cursor, 50);
      all.push(...page.reviewThreads);
      if (!page.pageInfo.hasNextPage || !page.pageInfo.endCursor) {
        break;
      }
      cursor = page.pageInfo.endCursor;
    }
    return all;
  }

  private async refreshChecks(detail: PullRequestDetailModel): Promise<void> {
    try {
      const checksData = await this.prData.listChecks(detail.ref, detail.pullRequest?.headSha);
      if (this.disposed) {
        return;
      }
      runInAction(() => {
        detail.checksStatus = checksData.checksStatus;
        detail.checks = [...checksData.checks];
        if (detail.pullRequest) {
          detail.pullRequest = { ...detail.pullRequest, checksStatus: checksData.checksStatus };
        }
      });
      this.scheduleChecksPollingIfNeeded();
    } catch {
      // Keep previous checks snapshot when background poll fails.
    }
  }

  private scheduleChecksPollingIfNeeded(): void {
    const detail = this.rootModel.activeDetailModel;
    const shouldPoll =
      this.rootModel.visible &&
      detail !== undefined &&
      (detail.checksStatus === 'pending' || detail.checksStatus === 'running');
    if (!shouldPoll) {
      this.stopChecksPolling();
      return;
    }
    if (this.checksTimer) {
      return;
    }
    this.checksTimer = setInterval(() => {
      const current = this.rootModel.activeDetailModel;
      if (!current || !this.rootModel.visible) {
        this.stopChecksPolling();
        return;
      }
      void this.refreshChecks(current);
    }, CHECKS_POLL_INTERVAL_MS);
  }

  private stopChecksPolling(): void {
    if (this.checksTimer) {
      clearInterval(this.checksTimer);
      this.checksTimer = undefined;
    }
  }

  private restorePersistedDrafts(detail: PullRequestDetailModel): void {
    try {
      const saved = this.presentationData.readPendingReview(detail.prKey);
      runInAction(() => {
        detail.pendingEvent = saved.event;
        detail.reviewDraftBody = saved.reviewBody;
        detail.commentDraftBody = saved.commentBody;
        detail.pendingComments = [...saved.pendingComments];
      });
    } catch {
      // Ignore malformed persisted drafts.
    }
  }

  private persistPendingReview(detail: PullRequestDetailModel): void {
    try {
      this.presentationData.savePendingReview(detail.prKey, {
        event: detail.pendingEvent,
        reviewBody: detail.reviewDraftBody,
        commentBody: detail.commentDraftBody,
        pendingComments: detail.pendingComments,
      });
    } catch {
      // Ignore storage persistence errors.
    }
  }

  private readViewedPathsForSha(prKey: string, headSha: string): string[] {
    if (!headSha) {
      return [];
    }
    try {
      const saved = this.presentationData.readViewedFiles(prKey);
      return saved && saved.headSha === headSha ? [...saved.paths] : [];
    } catch {
      return [];
    }
  }
}
