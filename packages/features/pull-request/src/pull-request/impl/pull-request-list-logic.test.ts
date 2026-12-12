import type { GitHubPullRequest, PullRequestListPreferences } from '@batonai/data-service';
import { describe, expect, it } from 'vitest';
import {
  collectAvailableAuthors,
  countActiveListFilters,
  filterAndSortPullRequests,
  groupPullRequests,
} from './pull-request-list-logic';

const basePrefs: PullRequestListPreferences = {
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
    makePr({ number: 10, title: 'Fix diff scroll', updatedAt: '2026-12-12T10:00:00.000Z' }),
    makePr({
      number: 11,
      repo: 'docs',
      title: 'Draft RFC',
      isDraft: true,
      author: { login: 'bob', avatarUrl: '', htmlUrl: '' },
      requestedReviewers: [],
      labels: [{ name: 'docs', color: '0e8a16', description: '' }],
      checksStatus: 'failed',
      reviewStatus: 'changes_requested',
      updatedAt: '2026-12-12T12:00:00.000Z',
    }),
    makePr({
      number: 12,
      title: 'Merged cleanup',
      status: 'merged',
      updatedAt: '2026-12-12T08:00:00.000Z',
    }),
  ];

  it('filters by state, involvement, draft, labels, checks, and search query', () => {
    expect(filterAndSortPullRequests(prs, basePrefs, 'alice').map((p) => p.number)).toEqual([
      11, 10,
    ]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, involvement: 'authored' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([10]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, involvement: 'review_requested' }, 'bob').map(
        (p) => p.number,
      ),
    ).toEqual([10]);
    expect(
      filterAndSortPullRequests(
        prs,
        { ...basePrefs, draft: 'draft', checksStatus: 'failed' },
        'alice',
      ).map((p) => p.number),
    ).toEqual([11]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, state: 'closed' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([12]);
    expect(
      filterAndSortPullRequests(prs, { ...basePrefs, searchQuery: 'diff' }, 'alice').map(
        (p) => p.number,
      ),
    ).toEqual([10]);
  });

  it('groups by repository, status, and author, and counts active filters', () => {
    const open = filterAndSortPullRequests(prs, basePrefs, 'alice');
    expect(groupPullRequests(open, 'repository')).toHaveLength(2);
    expect(groupPullRequests(open, 'status').map((g) => g.id)).toEqual([
      'status:draft',
      'status:open',
    ]);
    expect(collectAvailableAuthors(prs)).toEqual(['alice', 'bob']);
    expect(countActiveListFilters(basePrefs)).toBe(0);
    expect(countActiveListFilters({ ...basePrefs, author: 'bob', labels: ['ui', 'docs'] })).toBe(3);
  });
});
