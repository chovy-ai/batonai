import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import {
  type GitHubCheckJobLog,
  IPullRequestPresentationDataService,
  type PullRequestCommentFilter,
  type PullRequestGroupBy,
  type PullRequestLayoutPreferences,
  type PullRequestListPreferences,
  type PullRequestMergeMethod,
  type PullRequestRef,
  type PullRequestReviewEvent,
  type PullRequestSortDirection,
  type PullRequestSortField,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type {
  IPullRequestModel,
  IPullRequestService,
  PullRequestDetailTab,
} from '../pull-request.interface';
import { PullRequestListManager } from './pull-request-list-manager';
import { PullRequestListModel } from './pull-request-list-model';
import { PullRequestManager } from './pull-request-manager';
import { PullRequestModel } from './pull-request-model';

const FALLBACK_LIST_PREFERENCES: PullRequestListPreferences = {
  state: 'open',
  involvement: 'all',
  repositoryKey: '',
  author: '',
  labels: [],
  reviewStatus: 'all',
  checksStatus: 'all',
  draft: 'all',
  sortField: 'updated',
  sortDirection: 'desc',
  groupBy: 'repository',
  searchQuery: '',
};

const FALLBACK_LAYOUT: PullRequestLayoutPreferences = {
  detailWidth: 760,
  fileTreeOpen: true,
  fileTreeWidth: 240,
  hideTestFiles: false,
  commentFilter: 'all',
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

  readonly model: IPullRequestModel;

  constructor(
    instantiation: IInstantiationService,
    private readonly presentationData: IPullRequestPresentationDataService,
  ) {
    super();
    this.listModel = new PullRequestListModel(safeReadListPreferences(presentationData));
    this.rootModel = new PullRequestModel(this.listModel, safeReadLayout(presentationData));
    this.model = this.rootModel;
    this.listManager = this._register(
      instantiation.createInstance(PullRequestListManager, this.rootModel, this.listModel),
    );
    this.detailManager = this._register(
      instantiation.createInstance(PullRequestManager, this.rootModel, this.listManager),
    );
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
      await this.detailManager.open(initialRef);
    }
  }

  deactivate(): void {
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

  setListFilters(patch: Partial<PullRequestListPreferences>): void {
    this.listManager.updatePreferences(patch);
  }

  resetListFilters(): void {
    this.listManager.resetFilters();
  }

  setSearchQuery(query: string): void {
    this.listManager.updatePreferences({ searchQuery: query });
  }

  setSort(field: PullRequestSortField, direction: PullRequestSortDirection): void {
    this.listManager.updatePreferences({ sortField: field, sortDirection: direction });
  }

  setGroupBy(groupBy: PullRequestGroupBy): void {
    this.listManager.updatePreferences({ groupBy });
  }

  async selectPullRequest(ref: PullRequestRef): Promise<void> {
    await this.detailManager.open(ref);
  }

  clearSelection(): void {
    this.detailManager.clearSelection();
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
}
