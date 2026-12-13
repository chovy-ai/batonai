import type {
  GitHubPullRequest,
  PullRequestChecksStatus,
  PullRequestDraftFilter,
  PullRequestListPreferences,
  PullRequestRef,
  PullRequestReviewStatus,
} from '@batonai/data-service';

export interface ParsedPullRequestFilters {
  readonly labels?: readonly (readonly string[])[];
  readonly excludedLabels?: readonly string[];
  readonly author?: string;
  readonly hasAuthorQualifier?: boolean;
  readonly draft?: PullRequestDraftFilter;
  readonly reviewStatus?: PullRequestReviewStatus;
  readonly checksStatus?: PullRequestChecksStatus;
}

export interface ParsedPullRequestQuery {
  readonly text: string;
  readonly filters: ParsedPullRequestFilters;
}

const REVIEW_VALUES = new Map<string, PullRequestReviewStatus>([
  ['approved', 'approved'],
  ['changes_requested', 'changes_requested'],
  ['changes-requested', 'changes_requested'],
  ['required', 'pending'],
  ['review-required', 'pending'],
  ['pending', 'pending'],
  ['none', 'none'],
]);

const CHECKS_VALUES = new Map<string, PullRequestChecksStatus>([
  ['success', 'passed'],
  ['passing', 'passed'],
  ['passed', 'passed'],
  ['failure', 'failed'],
  ['failing', 'failed'],
  ['failed', 'failed'],
  ['running', 'running'],
  ['pending', 'pending'],
]);

const IGNORED_QUALIFIERS = new Set(
  `archived assignee base closed commenter comments created head in interactions involves
  language linked mentions merged milestone no org project reactions repo review-involves
  review-requested reviewed-by sort state team team-review-requested
  team-review-requested-user updated user user-review-requested`
    .trim()
    .split(/\s+/),
);

const QUOTED = String.raw`"((?:[^"\\]|\\"(?![\s,]|$)|\\)*)"`;
const QUERY_TOKEN = new RegExp(String.raw`(?:[^\s"]|${QUOTED})+`, 'g');
const QUOTED_PHRASE = new RegExp(`^${QUOTED}$`);
const QUOTED_OR_STRAY_QUOTE = new RegExp(`${QUOTED}|"`, 'g');
const LIST_ITEM = new RegExp(`(?:[^,"]|${QUOTED})+`, 'g');
const MAX_QUALIFIER_VALUES = 10;
const MAX_QUALIFIER_LENGTH = 200;
const MAX_TEXT_LENGTH = 200;

function boundedText(value: string, limit: number): string {
  if (value.length <= limit) {
    return value.trim();
  }
  const code = value.charCodeAt(limit - 1);
  const end = code >= 0xd800 && code <= 0xdbff ? limit - 1 : limit;
  return value.slice(0, end).trim();
}

function qualifierValue(raw: string): string {
  return raw
    .replace(QUOTED_OR_STRAY_QUOTE, (_, quoted?: string) => (quoted ?? '').replaceAll('\\"', '"'))
    .trim();
}

function splitQualifierList(raw: string): string[] {
  return (raw.match(LIST_ITEM) ?? [])
    .map((part) => qualifierValue(part))
    .filter((part) => part.length > 0);
}

function authorKey(login: string): string {
  return login.toLowerCase().replace(/^@me$/, 'me');
}

function labelKey(name: string): string {
  return name.trim().toLowerCase();
}

function labelGroupKey(group: readonly string[]): string {
  return JSON.stringify([...new Set(group.map(labelKey))].sort());
}

function uniqueBy<T>(values: readonly T[], key: (value: T) => string): T[] {
  const byKey = new Map<string, T>();
  for (const value of values) {
    const k = key(value);
    if (!byKey.has(k)) {
      byKey.set(k, value);
    }
  }
  return [...byKey.values()];
}

function boundedNames(names: readonly string[]): string[] {
  return uniqueBy(
    names.map((name) => boundedText(name, MAX_QUALIFIER_LENGTH)).filter((name) => name.length > 0),
    labelKey,
  ).slice(0, MAX_QUALIFIER_VALUES);
}

export function resolveAuthorFilterLogin(
  authorFilter: string,
  activeLogin: string | undefined,
): string {
  const key = authorKey(authorFilter);
  if (key === 'me' && activeLogin) {
    return activeLogin;
  }
  return authorFilter.startsWith('@') ? authorFilter.slice(1) : authorFilter;
}

interface MutableQueryParse {
  readonly text: string[];
  readonly labels: string[][];
  readonly excludedLabels: string[];
  author: string | null | undefined;
  draft: PullRequestDraftFilter | undefined;
  reviewStatus: PullRequestReviewStatus | undefined;
  checksStatus: PullRequestChecksStatus | undefined;
}

function applyNamespacedLabel(
  state: MutableQueryParse,
  rawName: string,
  rawRest: string,
  negated: boolean,
): boolean {
  const namespace = `${rawName}:`;
  const names = boundedNames(
    splitQualifierList(`${namespace}${rawRest}`)
      .map((name, index) => (index === 0 || name.includes(':') ? name : `${namespace}${name}`))
      .filter((name, index) => index > 0 || name !== namespace),
  );
  if (names.length === 0) {
    return false;
  }
  if (negated) {
    state.excludedLabels.push(...names);
  } else {
    state.labels.push(names);
  }
  return true;
}

function applyAuthorQualifier(state: MutableQueryParse, value: string, negated: boolean): boolean {
  if (negated) {
    return true;
  }
  const login = boundedText(value, MAX_QUALIFIER_LENGTH);
  if (state.author === undefined) {
    state.author = login;
  } else if (state.author === null || authorKey(state.author) !== authorKey(login)) {
    state.author = null;
  }
  return true;
}

function applyDraftQualifier(
  state: MutableQueryParse,
  key: string,
  lower: string,
  negated: boolean,
): boolean {
  if (key === 'draft') {
    if (lower !== 'true' && lower !== 'false') {
      return false;
    }
    state.draft = (lower === 'true') !== negated ? 'only' : 'hide';
    return true;
  }
  if (key === 'is') {
    if (lower === 'draft') {
      state.draft = negated ? 'hide' : 'only';
    }
    return true;
  }
  return false;
}

function applyStatusQualifier(
  state: MutableQueryParse,
  key: string,
  lower: string,
  negated: boolean,
): boolean {
  if (key === 'review') {
    const mapped = REVIEW_VALUES.get(lower);
    if (!mapped) {
      return false;
    }
    if (!negated) {
      state.reviewStatus = mapped;
    }
    return true;
  }
  if (key !== 'status' && key !== 'checks') {
    return false;
  }
  if (key === 'status' && lower === 'pending') {
    return true;
  }
  const mapped = CHECKS_VALUES.get(lower);
  if (!mapped) {
    return false;
  }
  if (!negated) {
    state.checksStatus = mapped;
  }
  return true;
}

function applyScalarQualifier(
  state: MutableQueryParse,
  key: string,
  value: string,
  negated: boolean,
): boolean {
  const lower = value.toLowerCase();
  return (
    applyDraftQualifier(state, key, lower, negated) ||
    applyStatusQualifier(state, key, lower, negated)
  );
}

function applyQualifierToken(state: MutableQueryParse, token: string): boolean {
  const qualifier = /^(-?)([A-Za-z][A-Za-z0-9_-]*):(.*)$/.exec(token);
  const rawRest = qualifier?.[3] ?? '';
  const value = qualifier === null ? '' : qualifierValue(rawRest);
  if (value.length === 0 || !qualifier) {
    return false;
  }
  const negated = qualifier[1] === '-';
  const rawName = qualifier[2] ?? '';
  const key = rawName.toLowerCase();

  if (key === 'label') {
    const names = boundedNames(splitQualifierList(rawRest));
    if (names.length === 0) {
      return false;
    }
    if (negated) {
      state.excludedLabels.push(...names);
    } else {
      state.labels.push(names);
    }
    return true;
  }
  if (key === 'author') {
    return applyAuthorQualifier(state, value, negated);
  }
  if (applyScalarQualifier(state, key, value, negated)) {
    return true;
  }
  if (IGNORED_QUALIFIERS.has(key) || (!negated && key === 'type' && value.toLowerCase() === 'pr')) {
    return true;
  }
  return !value.startsWith('/') && applyNamespacedLabel(state, rawName, rawRest, negated);
}

export function parsePullRequestQuery(raw: string): ParsedPullRequestQuery {
  const state: MutableQueryParse = {
    text: [],
    labels: [],
    excludedLabels: [],
    author: undefined,
    draft: undefined,
    reviewStatus: undefined,
    checksStatus: undefined,
  };

  for (const [token] of raw.matchAll(QUERY_TOKEN)) {
    if (applyQualifierToken(state, token)) {
      continue;
    }
    const words = QUOTED_PHRASE.test(token) ? qualifierValue(token) : token;
    if (words.length > 0) {
      state.text.push(words);
    }
  }

  return {
    text: boundedText(state.text.join(' '), MAX_TEXT_LENGTH),
    filters: {
      ...(state.labels.length === 0
        ? {}
        : { labels: uniqueBy(state.labels, labelGroupKey).slice(0, MAX_QUALIFIER_VALUES) }),
      ...(state.excludedLabels.length === 0
        ? {}
        : {
            excludedLabels: uniqueBy(state.excludedLabels, labelKey).slice(0, MAX_QUALIFIER_VALUES),
          }),
      ...(state.author === undefined
        ? {}
        : { hasAuthorQualifier: true, author: state.author === null ? undefined : state.author }),
      ...(state.draft === undefined ? {} : { draft: state.draft }),
      ...(state.reviewStatus === undefined ? {} : { reviewStatus: state.reviewStatus }),
      ...(state.checksStatus === undefined ? {} : { checksStatus: state.checksStatus }),
    },
  };
}

export function resolveEffectiveMenuValues(
  prefs: PullRequestListPreferences,
): Pick<PullRequestListPreferences, 'author' | 'draft' | 'reviewStatus' | 'checksStatus'> {
  const typed = parsePullRequestQuery(prefs.searchQuery).filters;
  const effectiveAuthor = typed.hasAuthorQualifier ? (typed.author ?? '') : prefs.author;
  return {
    author: effectiveAuthor && authorKey(effectiveAuthor) === 'me' ? 'me' : effectiveAuthor,
    draft: typed.draft ?? prefs.draft,
    reviewStatus: typed.reviewStatus ?? prefs.reviewStatus,
    checksStatus: typed.checksStatus ?? prefs.checksStatus,
  };
}

type SyncKey = 'author' | 'draft' | 'reviewStatus' | 'checksStatus';
const SYNC_KEYS: readonly SyncKey[] = ['author', 'draft', 'reviewStatus', 'checksStatus'];

export function syncQueryWithMenuChange(
  prefs: PullRequestListPreferences,
  patch: Partial<PullRequestListPreferences>,
): Partial<PullRequestListPreferences> {
  const shown = resolveEffectiveMenuValues(prefs);
  const replaced = SYNC_KEYS.filter((key) => {
    if (!(key in patch)) {
      return false;
    }
    const nextValue = patch[key];
    if (key === 'author') {
      const normalizedNext =
        typeof nextValue === 'string' && nextValue && authorKey(nextValue) === 'me'
          ? 'me'
          : (nextValue ?? '');
      return normalizedNext !== shown.author;
    }
    return nextValue !== shown[key];
  });

  if (replaced.length === 0 || !prefs.searchQuery) {
    return patch;
  }

  const removes = (token: string): boolean => {
    const parsed = parsePullRequestQuery(token).filters;
    return replaced.some((key) =>
      key === 'author' ? parsed.hasAuthorQualifier === true : parsed[key] !== undefined,
    );
  };

  const cuts = [...prefs.searchQuery.matchAll(QUERY_TOKEN)].filter((match) => removes(match[0]));
  if (cuts.length === 0) {
    return patch;
  }

  const nextQuery = cuts
    .reduceRight(
      (rest, match) =>
        rest.slice(0, match.index) + rest.slice(match.index + match[0].length).trimStart(),
      prefs.searchQuery,
    )
    .trim();

  return {
    ...patch,
    searchQuery: nextQuery,
  };
}

const PR_URL_RE = /^https?:\/\/([a-z0-9.-]+)\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)(?:[/?#].*)?$/i;

export function parsePullRequestUrlReference(raw: string): PullRequestRef | undefined {
  const trimmed = raw.trim();
  const match = PR_URL_RE.exec(trimmed);
  if (!match) {
    return undefined;
  }
  const host = match[1]?.toLowerCase();
  const owner = match[2];
  const repo = match[3];
  const num = Number.parseInt(match[4] ?? '', 10);
  if (!host || !owner || !repo || !Number.isFinite(num) || num <= 0) {
    return undefined;
  }
  return {
    repo: { host, owner, repo },
    number: num,
  };
}

export function foldSearchText(value: string): string {
  return value.normalize('NFKD').toLowerCase();
}

export function scorePullRequestMatch(pr: GitHubPullRequest, queryText: string): number {
  const needle = foldSearchText(queryText.trim());
  if (!needle) {
    return 0;
  }
  const num = needle.replace(/^#/u, '');
  if (String(pr.number) === num) {
    return 100;
  }
  const title = foldSearchText(pr.title);
  const terms = needle.split(/\s+/u).filter((term) => term.length > 0);
  if (title === needle) {
    return 90;
  }
  if (title.includes(needle)) {
    return 80;
  }
  if (terms.length > 1 && terms.every((term) => title.includes(term))) {
    return 70;
  }
  if (foldSearchText(pr.headBranch).includes(needle)) {
    return 60;
  }
  if (foldSearchText(pr.author?.login ?? '').includes(needle)) {
    return 50;
  }
  if (foldSearchText(`${pr.owner}/${pr.repo}`).includes(needle)) {
    return 40;
  }
  if (terms.some((term) => title.includes(term))) {
    return 30;
  }
  const haystack = foldSearchText(
    `#${pr.number} ${pr.title} ${pr.owner}/${pr.repo} ${pr.headBranch} ${pr.baseBranch} ${pr.author?.login ?? ''} ${pr.labels.map((l) => l.name).join(' ')} ${pr.body}`,
  );
  if (terms.every((term) => haystack.includes(term))) {
    return 10;
  }
  return 0;
}
