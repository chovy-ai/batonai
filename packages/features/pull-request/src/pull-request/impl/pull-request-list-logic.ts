import type {
  GitHubLabel,
  GitHubPullRequest,
  PullRequestListPreferences,
} from '@batonai/data-service';
import type { PullRequestGroup } from '../pull-request.interface';
import { formatRepoKey } from './pull-request-keys';

function matchesInvolvement(
  pr: GitHubPullRequest,
  involvement: PullRequestListPreferences['involvement'],
  activeLogin: string | undefined,
): boolean {
  if (involvement === 'all' || !activeLogin) {
    return true;
  }
  const me = activeLogin.toLowerCase();
  const isAuthor = pr.author?.login.toLowerCase() === me;
  const isRequested = pr.requestedReviewers.some((u) => u.login.toLowerCase() === me);
  const isAssignee = pr.assignees.some((u) => u.login.toLowerCase() === me);
  if (involvement === 'authored') {
    return isAuthor;
  }
  if (involvement === 'review_requested') {
    return isRequested;
  }
  return isAuthor || isRequested || isAssignee;
}

function matchesSearch(pr: GitHubPullRequest, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  if (`#${pr.number}`.includes(needle) || String(pr.number).includes(needle)) {
    return true;
  }
  return (
    pr.title.toLowerCase().includes(needle) ||
    pr.headBranch.toLowerCase().includes(needle) ||
    pr.baseBranch.toLowerCase().includes(needle) ||
    `${pr.owner}/${pr.repo}`.toLowerCase().includes(needle) ||
    (pr.author?.login.toLowerCase().includes(needle) ?? false) ||
    pr.labels.some((label) => label.name.toLowerCase().includes(needle))
  );
}

function matchesState(pr: GitHubPullRequest, state: PullRequestListPreferences['state']): boolean {
  if (state === 'all') {
    return true;
  }
  if (state === 'open') {
    return pr.status === 'open';
  }
  return pr.status === 'closed' || pr.status === 'merged';
}

function matchesDraft(pr: GitHubPullRequest, draft: PullRequestListPreferences['draft']): boolean {
  if (draft === 'all') {
    return true;
  }
  return draft === 'draft' ? pr.isDraft : !pr.isDraft;
}

function matchesLabels(pr: GitHubPullRequest, labels: readonly string[]): boolean {
  if (labels.length === 0) {
    return true;
  }
  const present = new Set(pr.labels.map((label) => label.name.toLowerCase()));
  return labels.every((wanted) => present.has(wanted.toLowerCase()));
}

function matchesFilters(
  pr: GitHubPullRequest,
  prefs: PullRequestListPreferences,
  activeLogin: string | undefined,
): boolean {
  if (!matchesState(pr, prefs.state) || !matchesDraft(pr, prefs.draft)) {
    return false;
  }
  if (prefs.repositoryKey && formatRepoKey(pr) !== prefs.repositoryKey.toLowerCase()) {
    return false;
  }
  if (prefs.author && pr.author?.login.toLowerCase() !== prefs.author.toLowerCase()) {
    return false;
  }
  if (prefs.reviewStatus !== 'all' && pr.reviewStatus !== prefs.reviewStatus) {
    return false;
  }
  if (prefs.checksStatus !== 'all' && pr.checksStatus !== prefs.checksStatus) {
    return false;
  }
  return (
    matchesLabels(pr, prefs.labels) &&
    matchesInvolvement(pr, prefs.involvement, activeLogin) &&
    matchesSearch(pr, prefs.searchQuery)
  );
}

function timestampValue(value: string | undefined): number {
  if (!value) {
    return 0;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function filterAndSortPullRequests(
  items: readonly GitHubPullRequest[],
  prefs: PullRequestListPreferences,
  activeLogin: string | undefined,
): GitHubPullRequest[] {
  const filtered = items.filter((pr) => matchesFilters(pr, prefs, activeLogin));
  const multiplier = prefs.sortDirection === 'asc' ? 1 : -1;
  return filtered.sort((left, right) => {
    let diff = 0;
    if (prefs.sortField === 'number') {
      diff = left.number - right.number;
    } else if (prefs.sortField === 'created') {
      diff = timestampValue(left.createdAt) - timestampValue(right.createdAt);
    } else {
      diff = timestampValue(left.updatedAt) - timestampValue(right.updatedAt);
    }
    if (diff !== 0) {
      return diff * multiplier;
    }
    return (left.number - right.number) * multiplier;
  });
}

function groupKeyAndLabel(
  pr: GitHubPullRequest,
  groupBy: PullRequestListPreferences['groupBy'],
): { readonly id: string; readonly label: string } {
  if (groupBy === 'repository') {
    return { id: formatRepoKey(pr), label: `${pr.owner}/${pr.repo}` };
  }
  if (groupBy === 'author') {
    const login = pr.author?.login || 'unknown';
    return { id: `author:${login}`, label: login };
  }
  if (groupBy === 'status') {
    const key = pr.status === 'open' && pr.isDraft ? 'draft' : pr.status;
    return { id: `status:${key}`, label: key };
  }
  return { id: 'all', label: '' };
}

export function groupPullRequests(
  items: readonly GitHubPullRequest[],
  groupBy: PullRequestListPreferences['groupBy'],
): PullRequestGroup[] {
  if (groupBy === 'none') {
    return items.length > 0 ? [{ id: 'all', label: '', items }] : [];
  }
  const buckets = new Map<string, { label: string; items: GitHubPullRequest[] }>();
  for (const pr of items) {
    const { id, label } = groupKeyAndLabel(pr, groupBy);
    const existing = buckets.get(id);
    if (existing) {
      existing.items.push(pr);
    } else {
      buckets.set(id, { label, items: [pr] });
    }
  }
  return [...buckets.entries()].map(([id, value]) => ({
    id,
    label: value.label,
    items: value.items,
  }));
}

export function collectAvailableAuthors(items: readonly GitHubPullRequest[]): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    if (item.author?.login) {
      seen.add(item.author.login);
    }
  }
  return [...seen].sort((a, b) => a.localeCompare(b));
}

export function collectAvailableLabels(
  items: readonly GitHubPullRequest[],
  repoLabels: Readonly<Record<string, readonly GitHubLabel[]>>,
): GitHubLabel[] {
  const byName = new Map<string, GitHubLabel>();
  for (const labels of Object.values(repoLabels)) {
    for (const label of labels) {
      byName.set(label.name.toLowerCase(), label);
    }
  }
  for (const item of items) {
    for (const label of item.labels) {
      if (!byName.has(label.name.toLowerCase())) {
        byName.set(label.name.toLowerCase(), label);
      }
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function countActiveListFilters(prefs: PullRequestListPreferences): number {
  let count = 0;
  if (prefs.state !== 'open') {
    count += 1;
  }
  if (prefs.involvement !== 'all') {
    count += 1;
  }
  if (prefs.repositoryKey) {
    count += 1;
  }
  if (prefs.author) {
    count += 1;
  }
  if (prefs.labels.length > 0) {
    count += prefs.labels.length;
  }
  if (prefs.reviewStatus !== 'all') {
    count += 1;
  }
  if (prefs.checksStatus !== 'all') {
    count += 1;
  }
  if (prefs.draft !== 'all') {
    count += 1;
  }
  return count;
}
