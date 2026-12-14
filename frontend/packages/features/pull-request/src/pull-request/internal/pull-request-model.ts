import type {
  GitHubAuthStatus,
  PullRequestLayoutPreferences,
  PullRequestRef,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  IPullRequestDetailModel,
  IPullRequestListModel,
  IPullRequestModel,
  PullRequestAvailability,
  PullRequestPanelTab,
  ResolvedGitHubRepository,
  UnavailableProjectInfo,
} from '../contract/pull-request.interface';
import type { PullRequestDetailModel } from './pull-request-detail-model';
import { formatPullRequestKey } from './pull-request-keys';
import type { PullRequestListModel } from './pull-request-list-model';

export class PullRequestModel implements IPullRequestModel {
  availability: PullRequestAvailability = 'checking';
  authStatus?: GitHubAuthStatus = undefined;
  activeAccountLogin?: string = undefined;
  repositories: ResolvedGitHubRepository[] = [];
  unavailableProjects: UnavailableProjectInfo[] = [];
  failedProjectPaths: string[] = [];
  readonly list: IPullRequestListModel;
  selectedRef?: PullRequestRef = undefined;
  openTabs: PullRequestPanelTab[] = [];
  rightPanelOpen = false;
  rightPanelMaximized = false;
  activeDetailModel?: PullRequestDetailModel = undefined;
  layout: PullRequestLayoutPreferences;
  visible = false;

  constructor(list: PullRequestListModel, initialLayout: PullRequestLayoutPreferences) {
    this.list = list;
    this.layout = initialLayout;
    makeAutoObservable(this, {
      authStatus: observable.ref,
      repositories: observable.ref,
      unavailableProjects: observable.ref,
      failedProjectPaths: observable.ref,
      selectedRef: observable.ref,
      openTabs: observable.ref,
      activeDetailModel: observable.ref,
      layout: observable.ref,
    });
  }

  get activeTabId(): string | null {
    return this.selectedRef ? formatPullRequestKey(this.selectedRef) : null;
  }

  get activeDetail(): IPullRequestDetailModel | undefined {
    return this.activeDetailModel;
  }
}
