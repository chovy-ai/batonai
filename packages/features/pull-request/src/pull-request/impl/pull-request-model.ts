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
  ResolvedGitHubRepository,
} from '../pull-request.interface';
import type { PullRequestDetailModel } from './pull-request-detail-model';
import type { PullRequestListModel } from './pull-request-list-model';

export class PullRequestModel implements IPullRequestModel {
  availability: PullRequestAvailability = 'checking';
  authStatus?: GitHubAuthStatus = undefined;
  activeAccountLogin?: string = undefined;
  repositories: ResolvedGitHubRepository[] = [];
  failedProjectPaths: string[] = [];
  readonly list: IPullRequestListModel;
  selectedRef?: PullRequestRef = undefined;
  activeDetailModel?: PullRequestDetailModel = undefined;
  layout: PullRequestLayoutPreferences;
  visible = false;

  constructor(list: PullRequestListModel, initialLayout: PullRequestLayoutPreferences) {
    this.list = list;
    this.layout = initialLayout;
    makeAutoObservable(this, {
      authStatus: observable.ref,
      repositories: observable.ref,
      failedProjectPaths: observable.ref,
      selectedRef: observable.ref,
      activeDetailModel: observable.ref,
      layout: observable.ref,
    });
  }

  get activeDetail(): IPullRequestDetailModel | undefined {
    return this.activeDetailModel;
  }
}
