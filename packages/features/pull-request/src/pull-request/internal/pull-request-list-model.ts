import type {
  GitHubCheckRun,
  GitHubLabel,
  GitHubPullRequest,
  PullRequestListPreferences,
  PullRequestSavedView,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  IPullRequestListModel,
  PullRequestAuthorFacet,
  PullRequestEffectiveMenuValues,
  PullRequestGroup,
  PullRequestLabelFacet,
  PullRequestPartialError,
} from '../contract/pull-request.interface';
import { formatPullRequestKey } from './pull-request-keys';
import {
  applyPullRequestOverrides,
  collectAuthorFacets,
  collectAvailableAuthors,
  collectAvailableLabels,
  collectLabelFacets,
  countActiveListFilters,
  filterAndSortPullRequests,
  groupPullRequests,
  type PullRequestListOverride,
} from './pull-request-list-logic';
import {
  parsePullRequestQuery,
  resolveEffectiveMenuValues,
  scorePullRequestMatch,
} from './pull-request-query';

export class PullRequestListModel implements IPullRequestListModel {
  loading = false;
  refreshing = false;
  loadingMore = false;
  hasMore = false;
  error?: string = undefined;
  partialErrors: PullRequestPartialError[] = [];
  lastLoadedAt?: number = undefined;
  activeAccountLogin?: string = undefined;
  preferences: PullRequestListPreferences;
  savedViews: PullRequestSavedView[];
  items: GitHubPullRequest[] = [];
  overrides: Map<string, PullRequestListOverride> = new Map();
  repoLabels: Record<string, readonly GitHubLabel[]> = {};
  rowChecks: Record<string, readonly GitHubCheckRun[]> = {};
  loadingRowChecks: Record<string, boolean> = {};
  closingKeys: string[] = [];

  constructor(
    initialPreferences: PullRequestListPreferences,
    initialSavedViews: readonly PullRequestSavedView[] = [],
  ) {
    this.preferences = initialPreferences;
    this.savedViews = [...initialSavedViews];
    makeAutoObservable(this, {
      items: observable.ref,
      overrides: observable.ref,
      partialErrors: observable.ref,
      savedViews: observable.ref,
      repoLabels: observable.shallow,
      rowChecks: observable.shallow,
      loadingRowChecks: observable.shallow,
      closingKeys: observable.ref,
    });
  }

  get effectiveItems(): readonly GitHubPullRequest[] {
    return applyPullRequestOverrides(this.items, this.overrides);
  }

  get filteredItems(): readonly GitHubPullRequest[] {
    return filterAndSortPullRequests(
      this.effectiveItems,
      this.preferences,
      this.activeAccountLogin,
    );
  }

  get groups(): readonly PullRequestGroup[] {
    return groupPullRequests(this.filteredItems, this.preferences, this.activeAccountLogin);
  }

  get authorFacets(): readonly PullRequestAuthorFacet[] {
    return collectAuthorFacets(this.effectiveItems, this.preferences.state);
  }

  get labelFacets(): readonly PullRequestLabelFacet[] {
    return collectLabelFacets(this.effectiveItems, this.repoLabels, this.preferences.state);
  }

  get availableAuthors(): readonly string[] {
    return collectAvailableAuthors(this.effectiveItems);
  }

  get availableLabels(): readonly GitHubLabel[] {
    return collectAvailableLabels(this.effectiveItems, this.repoLabels);
  }

  get activeFilterCount(): number {
    return countActiveListFilters(this.preferences);
  }

  get effectiveMenuValues(): PullRequestEffectiveMenuValues {
    return resolveEffectiveMenuValues(this.preferences);
  }

  get matchedElsewhereKeys(): ReadonlySet<string> {
    const searchText = parsePullRequestQuery(this.preferences.searchQuery).text;
    if (!searchText) {
      return new Set<string>();
    }
    const keys = new Set<string>();
    for (const pr of this.filteredItems) {
      if (scorePullRequestMatch(pr, searchText) <= 10) {
        keys.add(
          formatPullRequestKey({
            repo: { host: pr.host, owner: pr.owner, repo: pr.repo },
            number: pr.number,
          }),
        );
      }
    }
    return keys;
  }
}
