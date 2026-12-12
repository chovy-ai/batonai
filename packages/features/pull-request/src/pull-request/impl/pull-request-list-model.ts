import type {
  GitHubLabel,
  GitHubPullRequest,
  PullRequestListPreferences,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IPullRequestListModel, PullRequestGroup } from '../pull-request.interface';
import {
  collectAvailableAuthors,
  collectAvailableLabels,
  countActiveListFilters,
  filterAndSortPullRequests,
  groupPullRequests,
} from './pull-request-list-logic';

export class PullRequestListModel implements IPullRequestListModel {
  loading = false;
  refreshing = false;
  error?: string = undefined;
  lastLoadedAt?: number = undefined;
  activeAccountLogin?: string = undefined;
  preferences: PullRequestListPreferences;
  items: GitHubPullRequest[] = [];
  repoLabels: Record<string, readonly GitHubLabel[]> = {};

  constructor(initialPreferences: PullRequestListPreferences) {
    this.preferences = initialPreferences;
    makeAutoObservable(this, {
      items: observable.ref,
      repoLabels: observable.shallow,
    });
  }

  get filteredItems(): readonly GitHubPullRequest[] {
    return filterAndSortPullRequests(this.items, this.preferences, this.activeAccountLogin);
  }

  get groups(): readonly PullRequestGroup[] {
    return groupPullRequests(this.filteredItems, this.preferences.groupBy);
  }

  get availableAuthors(): readonly string[] {
    return collectAvailableAuthors(this.items);
  }

  get availableLabels(): readonly GitHubLabel[] {
    return collectAvailableLabels(this.items, this.repoLabels);
  }

  get activeFilterCount(): number {
    return countActiveListFilters(this.preferences);
  }
}
