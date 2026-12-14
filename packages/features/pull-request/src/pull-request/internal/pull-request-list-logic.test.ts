import type { GitHubPullRequest, PullRequestListPreferences } from '@batonai/data-service';
import { describe, expect, it } from 'vitest';
import {
  applyPullRequestOverrides,
  collectAuthorFacets,
  collectAvailableAuthors,
  collectLabelFacets,
  countActiveListFilters,
  createPullRequestOverride,
  filterAndSortPullRequests,
  groupPullRequests,
} from './pull-request-list-logic';
import {
  parsePullRequestQuery,
  parsePullRequestUrlReference,
  syncQueryWithMenuChange,
} from './pull-request-query';

const basePrefs: PullRequestListPreferences = {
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

function makePr(overrides: Partial<GitHubPullRequest>): GitHubPullRequest {
  return {
    host: 'github.com',
    owner: 'chovy-ai',
    repo: 'batonai',
    number: 1,
    nativeRef: 'PR_1',
    htmlUrl: 'https://github.com/chovy-ai/batonai/pull/1',
    title: 'Initial PR',
    body: '',
    author: { login: 'alice', avatarUrl: '', htmlUrl: '' },
    status: 'open',
    isDraft: false,
    baseBranch: 'main',
    headBranch: 'feat/a',
    headSha: 'sha1',
    additions: 10,
    deletions: 2,
    changedFiles: 1,
    mergeability: 'mergeable',
    mergeStateStatus: 'clean',
    autoMergeMethod: '',
    checksStatus: 'passed',
    reviewStatus: 'approved',
    unresolvedThreadCount: 0,
    commentCount: 0,
    labels: [{ name: 'ui', color: '0052cc', description: '' }],
    assignees: [],
    requestedReviewers: [{ login: 'bob', avatarUrl: '', htmlUrl: '' }],
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-11T10:00:00.000Z',
    ...overrides,
  };
}

describe('pull-request-list-logic', () => {
  const prs = [
    makePr({
      number: 10,
      title: 'Fix diff scroll',
      additions: 40,
      deletions: 10,
      updatedAt: '2026-12-12T10:00:00.000Z',
    }),
    makePr({
      number: 11,
      repo: 'docs',
      title: 'Draft RFC',
      isDraft: true,
      additions: 200,
      deletions: 5,
      author: { login: 'bob', avatarUrl: '', htmlUrl: '' },
      requestedReviewers: [{ login: 'alice', avatarUrl: '', htmlUrl: '' }],
      labels: [{ name: 'docs', color: '0e8a16', description: '' }],
      checksStatus: 'failed',
      reviewStatus: 'changes_requested',
      createdAt: '2026-12-12T05:00:00.000Z',
      updatedAt: '2026-12-12T12:00:00.000Z',
    }),
    makePr({
      number: 12,
      title: 'Merged cleanup',
      status: 'merged',
      updatedAt: '2026-12-12T08:00:00.000Z',
    }),
    makePr({
      number: 13,
      title: 'Closed experiment',
      status: 'closed',
      author: { login: 'carol', avatarUrl: '', htmlUrl: '' },
      requestedReviewers: [],
      updatedAt: '2026-12-12T09:00:00.000Z',
    }),
  ];

  it('filters by 4-state, involvement, draft, labels, checks, and query qualifiers', () => {
    expect(filterAndSortPullRequests(prs, basePrefs, 'alice').map((p) => p.number)).toEqual([
      10, 11,
    ]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, involvement: 'authored' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([10]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, involvement: 'reviewing' }, 'bob').map(
        (p) => p.number,
      ),
    ).toEqual([10]);
    expect(
      filterAndSortPullRequests(
        prs,
        { ...basePrefs, draft: 'only', checksStatus: 'failed' },
        'alice',
      ).map((p) => p.number),
    ).toEqual([11]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, state: 'merged' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([12]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, state: 'closed' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([13]);
    expect(
      filterAndSortPullRequests(
        prs,
        { ...basePrefs, searchQuery: 'label:ui -label:docs author:@me -is:draft diff' },
        'alice',
      ).map((p) => p.number),
    ).toEqual([10]);
  });

  it('sorts across 7 sort modes and groups by involvement when involvement is all', () => {
    const open = filterAndSortPullRequests(prs, basePrefs, 'alice');
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, sort: 'largest' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([11, 10]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, sort: 'smallest' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([10, 11]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, sort: 'updated' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([11, 10]);

    const grouped = groupPullRequests(open, basePrefs, 'alice');
    expect(grouped.map((g) => g.id)).toEqual(['authored', 'reviewRequested']);
    const authoredOnly = groupPullRequests(
      open,
      { ...basePrefs, involvement: 'authored' },
      'alice',
    );
    expect(authoredOnly[0]?.label).toBe('');

    expect(collectAvailableAuthors(prs)).toEqual(['alice', 'bob', 'carol']);
    expect(collectAuthorFacets(prs, 'all')[0]?.actor.login).toBe('alice');
    expect(collectLabelFacets(prs, {}, 'open').length).toBe(2);
    expect(countActiveListFilters(basePrefs)).toBe(0);
    expect(countActiveListFilters({ ...basePrefs, author: 'bob', labels: ['ui', 'docs'] })).toBe(3);
  });

  it('parses qualifiers, PR URLs, syncs menu changes, and applies optimistic overrides', () => {
    const parsed = parsePullRequestQuery('label:bug,urgent -label:wip is:draft review:approved');
    expect(parsed.filters.labels).toEqual([['bug', 'urgent']]);
    expect(parsed.filters.excludedLabels).toEqual(['wip']);
    expect(parsed.filters.draft).toBe('only');
    expect(parsed.filters.reviewStatus).toBe('approved');

    const synced = syncQueryWithMenuChange(
      { ...basePrefs, searchQuery: 'author:alice is:draft fix' },
      { draft: 'hide' },
    );
    expect(synced.searchQuery).toBe('author:alice fix');

    expect(parsePullRequestUrlReference('https://github.com/chovy-ai/batonai/pull/42')).toEqual({
      repo: { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' },
      number: 42,
    });

    const firstPr = prs[0];
    expect(firstPr).toBeDefined();
    if (firstPr) {
      const override = createPullRequestOverride(firstPr, 'close', Date.now(), 1);
      const overridden = applyPullRequestOverrides(
        [firstPr],
        new Map([['github.com/chovy-ai/batonai#10', override]]),
      );
      expect(overridden[0]?.status).toBe('closed');
    }
  });
});
