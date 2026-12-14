import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import {
  type GitHubCheckJobLog,
  type GitHubCheckRun,
  IPullRequestPresentationDataService,
  type PullRequestCommentFilter,
  type PullRequestLayoutPreferences,
  type PullRequestListPreferences,
  type PullRequestMergeMethod,
  type PullRequestRef,
  type PullRequestReviewEvent,
  type PullRequestSavedView,
  type PullRequestSortMode,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type {
  IPullRequestModel,
  IPullRequestService,
  PullRequestCommentActionResult,
  PullRequestDetailTab,
  PullRequestDetailTimelineOrder,
  PullRequestPanelTab,
  PullRequestQuickAction,
} from '../contract/pull-request.interface';
import { formatPullRequestKey, pullRequestRefFromItem } from './pull-request-keys';
import { PullRequestListManager } from './pull-request-list-manager';
import { PullRequestListModel } from './pull-request-list-model';
import { PullRequestManager } from './pull-request-manager';
import { PullRequestModel } from './pull-request-model';
import { parsePullRequestUrlReference } from './pull-request-query';

const FALLBACK_LIST_PREFERENCES: PullRequestListPreferences = {
  state: 'open',
  involvement: 'all',
  repositoryKey: '',
  author: '',
  labels: [],
  reviewStatus: 'all',
  checksStatus: 'all',
  draft: 'all',
  sort: 'ready',
  searchQuery: '',
};

const FALLBACK_LAYOUT: PullRequestLayoutPreferences = {
  detailWidth: 760,
  fileTreeOpen: true,
  fileTreeWidth: 240,
  hideTestFiles: false,
  commentFilter: { showBots: false, showResolved: false },
  diffViewMode: 'unified',
  diffWrapLines: false,
};

function safeReadListPreferences(
  presentation: IPullRequestPresentationDataService,
): PullRequestListPreferences {
  try {
    return presentation.readListPreferences();
  } catch {
    return FALLBACK_LIST_PREFERENCES;
  }
}

function safeReadSavedViews(
  presentation: IPullRequestPresentationDataService,
): readonly PullRequestSavedView[] {
  try {
    return presentation.readSavedViews();
  } catch {
    return [];
  }
}

function safeReadLayout(
  presentation: IPullRequestPresentationDataService,
): PullRequestLayoutPreferences {
  try {
    return presentation.readLayout();
  } catch {
    return FALLBACK_LAYOUT;
  }
}

export class PullRequestService extends Disposable implements IPullRequestService {
  static readonly deps = [IInstantiationService, IPullRequestPresentationDataService] as const;
  declare readonly _serviceBrand: undefined;

  private readonly listModel: PullRequestListModel;
  private readonly rootModel: PullRequestModel;
  private readonly listManager: PullRequestListManager;
  private readonly detailManager: PullRequestManager;
  private prefetchTimer?: ReturnType<typeof setTimeout>;

  readonly model: IPullRequestModel;

  constructor(
    instantiation: IInstantiationService,
    private readonly presentationData: IPullRequestPresentationDataService,
  ) {
    super();
    this.listModel = new PullRequestListModel(
      safeReadListPreferences(presentationData),
      safeReadSavedViews(presentationData),
    );
    this.rootModel = new PullRequestModel(this.listModel, safeReadLayout(presentationData));
    this.model = this.rootModel;
    this.listManager = this._register(
      instantiation.createInstance(PullRequestListManager, this.rootModel, this.listModel),
    );
    this.detailManager = this._register(
      instantiation.createInstance(PullRequestManager, this.rootModel, this.listManager),
    );
  }

  override dispose(): void {
    if (this.prefetchTimer) {
      clearTimeout(this.prefetchTimer);
      this.prefetchTimer = undefined;
    }
    super.dispose();
  }

  async activate(initialRef?: PullRequestRef): Promise<void> {
    runInAction(() => {
      this.rootModel.visible = true;
    });
    this.detailManager.syncVisibility(true);
    if (this.listManager.shouldAutoRefresh()) {
      await this.listManager.checkAvailabilityAndLoad();
    }
    if (initialRef) {
      await this.selectPullRequest(initialRef);
    }
  }

  deactivate(): void {
    if (this.prefetchTimer) {
      clearTimeout(this.prefetchTimer);
      this.prefetchTimer = undefined;
    }
    runInAction(() => {
      this.rootModel.visible = false;
    });
    this.detailManager.syncVisibility(false);
  }

  async recheckAvailability(): Promise<void> {
    await this.listManager.checkAvailabilityAndLoad();
  }

  async refreshList(): Promise<void> {
    await this.listManager.refreshRepositories();
  }

  async loadMore(): Promise<void> {
    await this.listManager.loadMore();
  }

  setListFilters(patch: Partial<PullRequestListPreferences>): void {
    this.listManager.updatePreferences(patch);
  }

  applyFiltersFromMenu(patch: Partial<PullRequestListPreferences>): void {
    this.listManager.applyFiltersFromMenu(patch);
  }

  resetListFilters(): void {
    this.listManager.resetFilters();
  }

  setSearchQuery(query: string): void {
    this.listManager.updatePreferences({ searchQuery: query });
  }

  setSort(sort: PullRequestSortMode): void {
    this.listManager.updatePreferences({ sort });
  }

  saveSavedViews(views: readonly PullRequestSavedView[]): void {
    this.listManager.saveSavedViews(views);
  }

  async openPullRequestUrl(raw: string): Promise<PullRequestRef | undefined> {
    const ref = parsePullRequestUrlReference(raw);
    if (!ref) {
      return undefined;
    }
    this.setSearchQuery('');
    await this.selectPullRequest(ref);
    return ref;
  }

  prefetchPullRequest(ref: PullRequestRef): void {
    if (this.prefetchTimer) {
      clearTimeout(this.prefetchTimer);
      this.prefetchTimer = undefined;
    }
    const key = formatPullRequestKey(ref);
    if (this.listModel.rowChecks[key] !== undefined) {
      return;
    }
    this.prefetchTimer = setTimeout(() => {
      this.prefetchTimer = undefined;
      void this.listManager.loadRowChecks(ref);
    }, 150);
  }

  loadRowChecks(ref: PullRequestRef): Promise<readonly GitHubCheckRun[]> {
    return this.listManager.loadRowChecks(ref);
  }

  runQuickAction(ref: PullRequestRef, action: PullRequestQuickAction): Promise<boolean> {
    return this.listManager.runQuickAction(ref, action);
  }

  closePullRequestsBatch(refs: readonly PullRequestRef[]): Promise<void> {
    return this.listManager.closeBatch(refs);
  }

  async selectPullRequest(ref: PullRequestRef): Promise<void> {
    this.ensureTab(ref);
    runInAction(() => {
      this.rootModel.rightPanelOpen = true;
    });
    await this.detailManager.open(ref);
    const loaded = this.rootModel.activeDetailModel?.pullRequest;
    if (loaded) {
      this.updateTabFromDetail(
        formatPullRequestKey(ref),
        loaded.title,
        loaded.status,
        loaded.isDraft,
      );
    }
  }

  clearSelection(): void {
    runInAction(() => {
      this.rootModel.rightPanelOpen = false;
      this.rootModel.rightPanelMaximized = false;
    });
    this.detailManager.clearSelection();
  }

  openRightPanel(): void {
    if (this.rootModel.openTabs.length === 0) {
      return;
    }
    runInAction(() => {
      this.rootModel.rightPanelOpen = true;
    });
    if (!this.rootModel.selectedRef) {
      const first = this.rootModel.openTabs[0];
      if (first) {
        void this.detailManager.open(first.ref);
      }
    }
  }

  closeRightPanel(): void {
    runInAction(() => {
      this.rootModel.rightPanelOpen = false;
      this.rootModel.rightPanelMaximized = false;
    });
  }

  toggleRightPanel(): void {
    if (this.rootModel.rightPanelOpen) {
      this.closeRightPanel();
    } else {
      this.openRightPanel();
    }
  }

  toggleRightPanelMaximized(): void {
    if (this.rootModel.rightPanelOpen) {
      runInAction(() => {
        this.rootModel.rightPanelMaximized = !this.rootModel.rightPanelMaximized;
      });
      return;
    }
    if (this.rootModel.openTabs.length === 0) {
      return;
    }
    runInAction(() => {
      this.rootModel.rightPanelOpen = true;
      this.rootModel.rightPanelMaximized = true;
    });
  }

  async activateTab(tabId: string): Promise<void> {
    const tab = this.rootModel.openTabs.find((item) => item.id === tabId);
    if (!tab) {
      return;
    }
    await this.selectPullRequest(tab.ref);
  }

  closeTab(tabId: string): void {
    const tabs = this.rootModel.openTabs;
    const index = tabs.findIndex((item) => item.id === tabId);
    if (index < 0) {
      return;
    }
    const nextTabs = tabs.filter((item) => item.id !== tabId);
    const activeKey = this.rootModel.selectedRef
      ? formatPullRequestKey(this.rootModel.selectedRef)
      : undefined;
    runInAction(() => {
      this.rootModel.openTabs = nextTabs;
    });
    if (nextTabs.length === 0) {
      this.clearSelection();
      return;
    }
    if (activeKey === tabId) {
      const fallback = nextTabs[Math.min(index, nextTabs.length - 1)] ?? nextTabs[0];
      if (fallback) {
        void this.detailManager.open(fallback.ref);
      }
    }
  }

  closeOtherTabs(tabId: string): void {
    const kept = this.rootModel.openTabs.find((item) => item.id === tabId);
    if (!kept) {
      return;
    }
    runInAction(() => {
      this.rootModel.openTabs = [kept];
    });
    void this.detailManager.open(kept.ref);
  }

  closeTabsToRight(tabId: string): void {
    const index = this.rootModel.openTabs.findIndex((item) => item.id === tabId);
    if (index < 0) {
      return;
    }
    const nextTabs = this.rootModel.openTabs.slice(0, index + 1);
    const activeKey = this.rootModel.selectedRef
      ? formatPullRequestKey(this.rootModel.selectedRef)
      : undefined;
    runInAction(() => {
      this.rootModel.openTabs = nextTabs;
    });
    if (activeKey && !nextTabs.some((item) => item.id === activeKey)) {
      const target = nextTabs[nextTabs.length - 1];
      if (target) {
        void this.detailManager.open(target.ref);
      }
    }
  }

  closeAllTabs(): void {
    runInAction(() => {
      this.rootModel.openTabs = [];
    });
    this.clearSelection();
  }

  moveTab(sourceId: string, targetId: string, edge: 'left' | 'right'): void {
    if (sourceId === targetId) {
      return;
    }
    const tabs = [...this.rootModel.openTabs];
    const sourceIndex = tabs.findIndex((item) => item.id === sourceId);
    const targetIndex = tabs.findIndex((item) => item.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) {
      return;
    }
    const [moved] = tabs.splice(sourceIndex, 1);
    if (!moved) {
      return;
    }
    const updatedTargetIndex = tabs.findIndex((item) => item.id === targetId);
    const insertAt = edge === 'left' ? updatedTargetIndex : updatedTargetIndex + 1;
    tabs.splice(insertAt, 0, moved);
    runInAction(() => {
      this.rootModel.openTabs = tabs;
    });
  }

  updateLayout(patch: Partial<PullRequestLayoutPreferences>): void {
    const next: PullRequestLayoutPreferences = { ...this.rootModel.layout, ...patch };
    runInAction(() => {
      this.rootModel.layout = next;
    });
    if (patch.commentFilter) {
      this.detailManager.syncCommentFilter(patch.commentFilter);
    }
    try {
      this.presentationData.saveLayout(next);
    } catch {
      // Ignore storage persistence errors.
    }
  }

  setCommentFilter(filter: PullRequestCommentFilter): void {
    this.updateLayout({ commentFilter: filter });
  }

  setActiveTab(tab: PullRequestDetailTab): void {
    this.detailManager.setActiveTab(tab);
  }

  setTimelineOrder(order: PullRequestDetailTimelineOrder): void {
    this.detailManager.setTimelineOrder(order);
  }

  async acknowledgeNewCommits(): Promise<void> {
    await this.detailManager.acknowledgeNewCommits();
  }

  async refreshDetail(): Promise<void> {
    await this.detailManager.refreshActive();
  }

  updateTitle(title: string): Promise<boolean> {
    return this.detailManager.updateTitle(title);
  }

  updateBody(body: string): Promise<boolean> {
    return this.detailManager.updateBody(body);
  }

  toggleDescriptionTask(taskIndex: number, checked: boolean): Promise<boolean> {
    return this.detailManager.toggleDescriptionTask(taskIndex, checked);
  }

  setBaseBranch(baseBranch: string): Promise<boolean> {
    return this.detailManager.setBaseBranch(baseBranch);
  }

  setLabels(labels: readonly string[]): Promise<boolean> {
    return this.detailManager.setLabels(labels);
  }

  merge(method: PullRequestMergeMethod, deleteBranch: boolean): Promise<boolean> {
    return this.detailManager.merge(method, deleteBranch);
  }

  setDraft(draft: boolean): Promise<boolean> {
    return this.detailManager.setDraft(draft);
  }

  close(): Promise<boolean> {
    return this.detailManager.close();
  }

  reopen(): Promise<boolean> {
    return this.detailManager.reopen();
  }

  updateBranch(): Promise<boolean> {
    return this.detailManager.updateBranch();
  }

  setAutoMerge(enabled: boolean, method?: PullRequestMergeMethod): Promise<boolean> {
    return this.detailManager.setAutoMerge(enabled, method);
  }

  rerunChecks(failedOnly: boolean): Promise<boolean> {
    return this.detailManager.rerunChecks(failedOnly);
  }

  readJobLog(jobId: number): Promise<GitHubCheckJobLog | undefined> {
    return this.detailManager.readJobLog(jobId);
  }

  createComment(body: string): Promise<boolean> {
    return this.detailManager.createComment(body);
  }

  commentAndClose(body: string): Promise<PullRequestCommentActionResult> {
    return this.detailManager.commentAndClose(body);
  }

  commentAndReopen(body: string): Promise<PullRequestCommentActionResult> {
    return this.detailManager.commentAndReopen(body);
  }

  updateComment(commentId: number, body: string): Promise<boolean> {
    return this.detailManager.updateComment(commentId, body);
  }

  deleteComment(commentId: number): Promise<boolean> {
    return this.detailManager.deleteComment(commentId);
  }

  replyToReviewThread(threadNativeRef: string, body: string): Promise<boolean> {
    return this.detailManager.replyToReviewThread(threadNativeRef, body);
  }

  setReviewThreadResolved(threadNativeRef: string, resolved: boolean): Promise<boolean> {
    return this.detailManager.setReviewThreadResolved(threadNativeRef, resolved);
  }

  addPendingComment(path: string, line: number, side: 'LEFT' | 'RIGHT', body: string): void {
    this.detailManager.addPendingComment(path, line, side, body);
  }

  updatePendingComment(commentId: string, body: string): void {
    this.detailManager.updatePendingComment(commentId, body);
  }

  removePendingComment(commentId: string): void {
    this.detailManager.removePendingComment(commentId);
  }

  clearPendingComments(): void {
    this.detailManager.clearPendingComments();
  }

  requestOpenReviewComposer(): void {
    this.detailManager.requestOpenReviewComposer();
  }

  setReviewDraftEvent(event: PullRequestReviewEvent): void {
    this.detailManager.setReviewDraftEvent(event);
  }

  setReviewDraftBody(body: string): void {
    this.detailManager.setReviewDraftBody(body);
  }

  setCommentDraftBody(body: string): void {
    this.detailManager.setCommentDraftBody(body);
  }

  submitReview(event: PullRequestReviewEvent, body: string): Promise<boolean> {
    return this.detailManager.submitReview(event, body);
  }

  setFileViewed(path: string, viewed: boolean): void {
    this.detailManager.setFileViewed(path, viewed);
  }

  private ensureTab(ref: PullRequestRef): void {
    const id = formatPullRequestKey(ref);
    if (this.rootModel.openTabs.some((tab) => tab.id === id)) {
      return;
    }
    const listed = this.listModel.effectiveItems.find(
      (item) => formatPullRequestKey(pullRequestRefFromItem(item)) === id,
    );
    const nextTab: PullRequestPanelTab = {
      id,
      ref,
      title: listed?.title ?? `#${ref.number}`,
      fullName: `${ref.repo.owner}/${ref.repo.repo}`,
      number: ref.number,
      status: listed?.status ?? 'open',
      isDraft: listed?.isDraft ?? false,
    };
    runInAction(() => {
      this.rootModel.openTabs = [...this.rootModel.openTabs, nextTab];
    });
  }

  private updateTabFromDetail(
    id: string,
    title: string,
    status: PullRequestPanelTab['status'],
    isDraft: boolean,
  ): void {
    const index = this.rootModel.openTabs.findIndex((tab) => tab.id === id);
    if (index < 0) {
      return;
    }
    const current = this.rootModel.openTabs[index];
    if (!current) {
      return;
    }
    runInAction(() => {
      const nextTabs = [...this.rootModel.openTabs];
      nextTabs[index] = { ...current, title, status, isDraft };
      this.rootModel.openTabs = nextTabs;
    });
  }
}
