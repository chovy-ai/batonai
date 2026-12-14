import type {
  GitHubLabel,
  GitHubPullRequest,
  PullRequestListPreferences,
  PullRequestSortMode,
  PullRequestStatus,
} from '@batonai/data-service';
import type {
  PullRequestAuthorFacet,
  PullRequestGroup,
  PullRequestGroupKey,
  PullRequestLabelFacet,
  PullRequestQuickAction,
} from '../contract/pull-request.interface';
import { formatPullRequestKey, formatRepoKey, pullRequestRefFromItem } from './pull-request-keys';
import {
  parsePullRequestQuery,
  resolveAuthorFilterLogin,
  resolveEffectiveMenuValues,
  scorePullRequestMatch,
} from './pull-request-query';

export const PULL_REQUEST_OVERRIDE_TRUST_MS = 60_000;

export interface PullRequestListOverride {
  readonly status: PullRequestStatus;
  readonly isDraft?: boolean;
  readonly updatedAt: string;
  readonly token: number;
  readonly at: number;
}

export function createPullRequestOverride(
  pr: Pick<GitHubPullRequest, 'status' | 'isDraft'>,
  action: PullRequestQuickAction,
  nowMs: number,
  token: number,
): PullRequestListOverride {
  const updatedAt = new Date(nowMs).toISOString();
  switch (action) {
    case 'close':
      return { status: 'closed', updatedAt, token, at: nowMs };
    case 'reopen':
      return { status: 'open', updatedAt, token, at: nowMs };
    case 'merge':
      return { status: 'merged', updatedAt, token, at: nowMs };
    case 'ready':
      return { status: pr.status, isDraft: false, updatedAt, token, at: nowMs };
  }
}

export function applyPullRequestOverrides(
  items: readonly GitHubPullRequest[],
  overrides: ReadonlyMap<string, PullRequestListOverride>,
): GitHubPullRequest[] {
  if (overrides.size === 0) {
    return [...items];
  }
  return items.map((pr) => {
    const override = overrides.get(formatPullRequestKey(pullRequestRefFromItem(pr)));
    if (!override) {
      return pr;
    }
    return {
      ...pr,
      status: override.status,
      isDraft: override.isDraft ?? pr.isDraft,
      updatedAt: override.updatedAt,
    };
  });
}

export function settlePullRequestOverrides(
  overrides: ReadonlyMap<string, PullRequestListOverride>,
  answered: readonly GitHubPullRequest[],
  nowMs: number,
): Map<string, PullRequestListOverride> {
  const byKey = new Map(
    answered.map((pr) => [formatPullRequestKey(pullRequestRefFromItem(pr)), pr]),
  );
  const kept = new Map<string, PullRequestListOverride>();
  for (const [key, override] of overrides) {
    const row = byKey.get(key);
    if (!row) {
      if (nowMs - override.at <= PULL_REQUEST_OVERRIDE_TRUST_MS) {
        kept.set(key, override);
      }
      continue;
    }
    const agrees =
      row.status === override.status &&
      (override.isDraft === undefined || row.isDraft === override.isDraft);
    const outranked = nowMs - override.at > PULL_REQUEST_OVERRIDE_TRUST_MS;
    if (!agrees && !outranked) {
      kept.set(key, override);
    }
  }
  return kept;
}

function normalize(value: string | undefined): string | null {
  const trimmed = value?.trim().toLowerCase() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

function isAuthoredByViewer(pr: GitHubPullRequest, activeLogin: string | undefined): boolean {
  const viewer = normalize(activeLogin);
  return viewer !== null && normalize(pr.author?.login) === viewer;
}

function isViewerReviewRequested(pr: GitHubPullRequest, activeLogin: string | undefined): boolean {
  const viewer = normalize(activeLogin);
  return (
    viewer !== null &&
    pr.requestedReviewers.some((reviewer) => normalize(reviewer.login) === viewer)
  );
}

function matchesInvolvement(
  pr: GitHubPullRequest,
  involvement: PullRequestListPreferences['involvement'],
  activeLogin: string | undefined,
): boolean {
  if (involvement === 'all' || !activeLogin) {
    return true;
  }
  if (involvement === 'authored') {
    return isAuthoredByViewer(pr, activeLogin);
  }
  return isViewerReviewRequested(pr, activeLogin);
}

function matchesState(pr: GitHubPullRequest, state: PullRequestListPreferences['state']): boolean {
  if (state === 'all') {
    return true;
  }
  return pr.status === state;
}

function matchesDraft(pr: GitHubPullRequest, draft: PullRequestListPreferences['draft']): boolean {
  if (draft === 'all') {
    return true;
  }
  return draft === 'only' ? pr.isDraft : !pr.isDraft;
}

function matchesLabels(
  pr: GitHubPullRequest,
  menuLabels: readonly string[],
  typedLabelGroups: readonly (readonly string[])[] | undefined,
  excludedLabels: readonly string[] | undefined,
): boolean {
  const present = new Set(pr.labels.map((label) => label.name.trim().toLowerCase()));
  for (const wanted of menuLabels) {
    if (!present.has(wanted.trim().toLowerCase())) {
      return false;
    }
  }
  if (typedLabelGroups) {
    for (const group of typedLabelGroups) {
      if (!group.some((wanted) => present.has(wanted.trim().toLowerCase()))) {
        return false;
      }
    }
  }
  if (excludedLabels) {
    for (const excluded of excludedLabels) {
      if (present.has(excluded.trim().toLowerCase())) {
        return false;
      }
    }
  }
  return true;
}

function matchesChecks(
  pr: GitHubPullRequest,
  checksFilter: PullRequestListPreferences['checksStatus'],
): boolean {
  if (checksFilter === 'all') {
    return true;
  }
  if (checksFilter === 'failed') {
    return pr.checksStatus === 'failed' || pr.checksStatus === 'cancelled';
  }
  return pr.checksStatus === checksFilter;
}

function matchesFilters(
  pr: GitHubPullRequest,
  prefs: PullRequestListPreferences,
  activeLogin: string | undefined,
): boolean {
  if (!matchesState(pr, prefs.state)) {
    return false;
  }
  if (prefs.repositoryKey && formatRepoKey(pr) !== prefs.repositoryKey.toLowerCase()) {
    return false;
  }
  if (!matchesInvolvement(pr, prefs.involvement, activeLogin)) {
    return false;
  }

  const parsed = parsePullRequestQuery(prefs.searchQuery);
  const effective = resolveEffectiveMenuValues(prefs);

  if (!matchesDraft(pr, effective.draft)) {
    return false;
  }
  if (effective.reviewStatus !== 'all' && pr.reviewStatus !== effective.reviewStatus) {
    return false;
  }
  if (!matchesChecks(pr, effective.checksStatus)) {
    return false;
  }
  if (effective.author) {
    const resolvedAuthor = resolveAuthorFilterLogin(effective.author, activeLogin).toLowerCase();
    if (pr.author?.login.toLowerCase() !== resolvedAuthor) {
      return false;
    }
  }
  if (!matchesLabels(pr, prefs.labels, parsed.filters.labels, parsed.filters.excludedLabels)) {
    return false;
  }
  if (parsed.text && scorePullRequestMatch(pr, parsed.text) === 0) {
    return false;
  }
  return true;
}

function timestampValue(value: string | undefined): number {
  if (!value) {
    return 0;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function compareByRecency(left: GitHubPullRequest, right: GitHubPullRequest): number {
  const diff = timestampValue(right.updatedAt) - timestampValue(left.updatedAt);
  return diff !== 0 ? diff : right.number - left.number;
}

function mergeReadinessTier(pr: GitHubPullRequest): number {
  if (pr.mergeability === 'conflicting') {
    return 4;
  }
  if (pr.status !== 'open') {
    return 3;
  }
  if (pr.isDraft) {
    return 2;
  }
  if (pr.checksStatus === 'passed' && pr.reviewStatus === 'approved') {
    return 0;
  }
  if (pr.checksStatus === 'passed') {
    return 1;
  }
  return 2;
}

function blockedOnAuthorTier(pr: GitHubPullRequest): number {
  if (pr.status !== 'open') {
    return 6;
  }
  if (pr.mergeability === 'conflicting') {
    return 0;
  }
  if (pr.reviewStatus === 'changes_requested') {
    return 1;
  }
  if (pr.checksStatus === 'failed' || pr.checksStatus === 'cancelled') {
    return 2;
  }
  if (pr.isDraft) {
    return 3;
  }
  if (pr.checksStatus === 'passed' && pr.reviewStatus === 'approved') {
    return 5;
  }
  return 4;
}

function rankGroupEntries(
  items: readonly GitHubPullRequest[],
  sort: PullRequestSortMode,
  groupKey: PullRequestGroupKey,
  involvement: PullRequestListPreferences['involvement'],
  searchText: string,
): GitHubPullRequest[] {
  const list = [...items];
  const hasSearch = searchText.trim().length > 0;
  if (hasSearch && (sort === 'ready' || sort === 'blocked')) {
    return list.sort((left, right) => {
      const byScore =
        scorePullRequestMatch(right, searchText) - scorePullRequestMatch(left, searchText);
      return byScore !== 0 ? byScore : compareByRecency(left, right);
    });
  }

  if (sort === 'ready') {
    return list.sort((left, right) => {
      const byTier = mergeReadinessTier(left) - mergeReadinessTier(right);
      if (byTier !== 0) {
        return byTier;
      }
      const leftSize = left.additions + left.deletions;
      const rightSize = right.additions + right.deletions;
      const measured = Number(rightSize > 0) - Number(leftSize > 0);
      return measured || leftSize - rightSize || compareByRecency(left, right);
    });
  }

  if (sort === 'blocked') {
    const role =
      groupKey === 'others' ? involvement : groupKey === 'authored' ? 'authored' : 'reviewing';
    if (role === 'all') {
      return list.sort(compareByRecency);
    }
    if (role === 'authored') {
      return list.sort((left, right) => {
        const byTier = blockedOnAuthorTier(left) - blockedOnAuthorTier(right);
        return byTier !== 0 ? byTier : compareByRecency(left, right);
      });
    }
    return list.sort((left, right) => {
      const byOpen = Number(left.status !== 'open') - Number(right.status !== 'open');
      return byOpen !== 0 ? byOpen : compareByRecency(left, right);
    });
  }

  if (sort === 'updated') {
    return list.sort(compareByRecency);
  }

  if (sort === 'newest' || sort === 'oldest') {
    return list.sort((left, right) => {
      const leftCreated = timestampValue(left.createdAt);
      const rightCreated = timestampValue(right.createdAt);
      const measured = Number(rightCreated > 0) - Number(leftCreated > 0);
      const dated = leftCreated - rightCreated;
      return measured || (sort === 'newest' ? -dated : dated) || compareByRecency(left, right);
    });
  }

  return list.sort((left, right) => {
    const leftSize = left.additions + left.deletions;
    const rightSize = right.additions + right.deletions;
    const measured = Number(rightSize > 0) - Number(leftSize > 0);
    const sized = leftSize - rightSize;
    return measured || (sort === 'largest' ? -sized : sized) || compareByRecency(left, right);
  });
}

export function filterAndSortPullRequests(
  items: readonly GitHubPullRequest[],
  prefs: PullRequestListPreferences,
  activeLogin: string | undefined,
): GitHubPullRequest[] {
  const filtered = items.filter((pr) => matchesFilters(pr, prefs, activeLogin));
  const searchText = parsePullRequestQuery(prefs.searchQuery).text;
  return rankGroupEntries(filtered, prefs.sort, 'others', prefs.involvement, searchText);
}

export function groupPullRequests(
  items: readonly GitHubPullRequest[],
  prefs: PullRequestListPreferences,
  activeLogin: string | undefined,
): PullRequestGroup[] {
  const searchText = parsePullRequestQuery(prefs.searchQuery).text;
  if (prefs.involvement !== 'all') {
    if (items.length === 0) {
      return [];
    }
    return [
      {
        id: 'others',
        label: '',
        items: rankGroupEntries(items, prefs.sort, 'others', prefs.involvement, searchText),
      },
    ];
  }

  const buckets: Record<PullRequestGroupKey, GitHubPullRequest[]> = {
    authored: [],
    reviewRequested: [],
    others: [],
  };

  for (const pr of items) {
    if (isAuthoredByViewer(pr, activeLogin)) {
      buckets.authored.push(pr);
    } else if (isViewerReviewRequested(pr, activeLogin)) {
      buckets.reviewRequested.push(pr);
    } else {
      buckets.others.push(pr);
    }
  }

  const order: readonly PullRequestGroupKey[] = ['authored', 'reviewRequested', 'others'];
  return order
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({
      id: key,
      label: key,
      items: rankGroupEntries(buckets[key], prefs.sort, key, prefs.involvement, searchText),
    }));
}

export function collectAuthorFacets(
  items: readonly GitHubPullRequest[],
  state: PullRequestListPreferences['state'],
): PullRequestAuthorFacet[] {
  const byLogin = new Map<string, PullRequestAuthorFacet>();
  for (const pr of items) {
    if (!pr.author?.login) {
      continue;
    }
    const key = pr.author.login.toLowerCase();
    const inState = matchesState(pr, state);
    const held = byLogin.get(key);
    byLogin.set(key, {
      actor: held?.actor ?? pr.author,
      count: (held?.count ?? 0) + Number(inState),
      mergedCount: (held?.mergedCount ?? 0) + Number(pr.status === 'merged'),
    });
  }
  return [...byLogin.values()]
    .filter((facet) => facet.count > 0)
    .sort(
      (left, right) =>
        right.mergedCount - left.mergedCount ||
        right.count - left.count ||
        left.actor.login.localeCompare(right.actor.login),
    );
}

export function collectLabelFacets(
  items: readonly GitHubPullRequest[],
  repoLabels: Readonly<Record<string, readonly GitHubLabel[]>>,
  state: PullRequestListPreferences['state'],
): PullRequestLabelFacet[] {
  const byName = new Map<string, PullRequestLabelFacet>();
  for (const labels of Object.values(repoLabels)) {
    for (const label of labels) {
      const key = label.name.trim().toLowerCase();
      if (!byName.has(key)) {
        byName.set(key, { ...label, count: 0 });
      }
    }
  }
  for (const pr of items) {
    if (!matchesState(pr, state)) {
      continue;
    }
    for (const label of pr.labels) {
      const key = label.name.trim().toLowerCase();
      const held = byName.get(key);
      byName.set(key, {
        ...label,
        name: held?.name ?? label.name,
        color: held?.color ?? label.color,
        count: (held?.count ?? 0) + 1,
      });
    }
  }
  return [...byName.values()].sort(
    (left, right) => right.count - left.count || left.name.localeCompare(right.name),
  );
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
  return collectLabelFacets(items, repoLabels, 'all');
}

export function countActiveListFilters(prefs: PullRequestListPreferences): number {
  const effective = resolveEffectiveMenuValues(prefs);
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
  if (effective.author) {
    count += 1;
  }
  if (prefs.labels.length > 0) {
    count += prefs.labels.length;
  }
  if (effective.reviewStatus !== 'all') {
    count += 1;
  }
  if (effective.checksStatus !== 'all') {
    count += 1;
  }
  if (effective.draft !== 'all') {
    count += 1;
  }
  return count;
}
