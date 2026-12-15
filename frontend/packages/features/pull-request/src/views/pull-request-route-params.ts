import type {
  PullRequestChecksStatus,
  PullRequestDraftFilter,
  PullRequestInvolvementFilter,
  PullRequestListPreferences,
  PullRequestListStateFilter,
  PullRequestRef,
  PullRequestReviewStatus,
  PullRequestSortMode,
} from '../pull-request';

const VALID_PR_STATES = new Set<PullRequestListStateFilter>(['open', 'closed', 'merged', 'all']);
const VALID_PR_INVOLVEMENTS = new Set<PullRequestInvolvementFilter>([
  'all',
  'reviewing',
  'authored',
]);
const VALID_PR_SORTS = new Set<PullRequestSortMode>([
  'ready',
  'blocked',
  'updated',
  'newest',
  'oldest',
  'largest',
  'smallest',
]);
const VALID_PR_DRAFTS = new Set<PullRequestDraftFilter>(['all', 'only', 'hide']);
const VALID_PR_REVIEWS = new Set<PullRequestReviewStatus | 'all'>([
  'all',
  'none',
  'pending',
  'approved',
  'changes_requested',
]);
const VALID_PR_CHECKS = new Set<PullRequestChecksStatus | 'all'>([
  'all',
  'none',
  'pending',
  'running',
  'passed',
  'failed',
  'cancelled',
]);

export function parsePullRequestRefFromParams(
  repoParam: string | null,
  numberParam: string | null,
): PullRequestRef | undefined {
  if (!repoParam || !numberParam) {
    return undefined;
  }
  const num = Number.parseInt(numberParam, 10);
  if (!Number.isFinite(num) || num <= 0) {
    return undefined;
  }
  const parts = repoParam.split('/').filter(Boolean);
  if (parts.length === 2) {
    return {
      repo: { host: 'github.com', owner: parts[0] ?? '', repo: parts[1] ?? '' },
      number: num,
    };
  }
  if (parts.length === 3) {
    return {
      repo: { host: parts[0] ?? 'github.com', owner: parts[1] ?? '', repo: parts[2] ?? '' },
      number: num,
    };
  }
  return undefined;
}

export function parsePullRequestSearchPatch(
  params: URLSearchParams,
): Partial<PullRequestListPreferences> {
  const patch: Record<string, unknown> = {};
  const state = params.get('state') as PullRequestListStateFilter | null;
  if (state && VALID_PR_STATES.has(state)) {
    patch.state = state;
  }
  const involvement = params.get('involvement') as PullRequestInvolvementFilter | null;
  if (involvement && VALID_PR_INVOLVEMENTS.has(involvement)) {
    patch.involvement = involvement;
  }
  const sort = params.get('sort') as PullRequestSortMode | null;
  if (sort && VALID_PR_SORTS.has(sort)) {
    patch.sort = sort;
  }
  const project = params.get('project');
  if (project !== null) {
    patch.repositoryKey = project;
  }
  const author = params.get('author');
  if (author !== null) {
    patch.author = author;
  }
  const draft = params.get('draft') as PullRequestDraftFilter | null;
  if (draft && VALID_PR_DRAFTS.has(draft)) {
    patch.draft = draft;
  }
  const review = params.get('review') as PullRequestReviewStatus | 'all' | null;
  if (review && VALID_PR_REVIEWS.has(review)) {
    patch.reviewStatus = review;
  }
  const checks = params.get('checks') as PullRequestChecksStatus | 'all' | null;
  if (checks && VALID_PR_CHECKS.has(checks)) {
    patch.checksStatus = checks;
  }
  const q = params.get('q');
  if (q !== null) {
    patch.searchQuery = q;
  }
  const labels = params.getAll('labels').filter(Boolean);
  if (labels.length > 0) {
    patch.labels = labels;
  }
  return patch as Partial<PullRequestListPreferences>;
}

export function writePullRequestPrefsToParams(
  params: URLSearchParams,
  prefs: PullRequestListPreferences,
): void {
  const setOrDelete = (key: string, value: string, defaultValue: string) => {
    if (value && value !== defaultValue) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
  };
  setOrDelete('state', prefs.state, 'open');
  setOrDelete('involvement', prefs.involvement, 'all');
  setOrDelete('sort', prefs.sort, 'ready');
  setOrDelete('project', prefs.repositoryKey, '');
  setOrDelete('author', prefs.author, '');
  setOrDelete('draft', prefs.draft, 'all');
  setOrDelete('review', prefs.reviewStatus, 'all');
  setOrDelete('checks', prefs.checksStatus, 'all');
  setOrDelete('q', prefs.searchQuery.trim(), '');
  params.delete('labels');
  for (const label of prefs.labels) {
    params.append('labels', label);
  }
}

export function buildPullRequestsRouteUrl(prefs?: PullRequestListPreferences): string {
  if (!prefs) {
    return '/pulls';
  }
  const params = new URLSearchParams();
  writePullRequestPrefsToParams(params, prefs);
  const query = params.toString();
  return query ? `/pulls?${query}` : '/pulls';
}
