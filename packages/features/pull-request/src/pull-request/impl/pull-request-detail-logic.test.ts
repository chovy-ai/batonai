import type {
  GitHubCheckRun,
  GitHubComment,
  GitHubPullRequest,
  GitHubPullRequestCommit,
  GitHubReview,
  GitHubReviewThread,
} from '@batonai/data-service';
import { describe, expect, it } from 'vitest';
import {
  buildConversationItems,
  buildTimelineItems,
  deriveMergeActionState,
  summarizeChecks,
} from './pull-request-detail-logic';

const pr: GitHubPullRequest = {
  host: 'github.com',
  owner: 'chovy-ai',
  repo: 'batonai',
  number: 7,
  nativeRef: 'PR_7',
  htmlUrl: 'https://github.com/chovy-ai/batonai/pull/7',
  title: 'Test PR',
  body: '',
  author: { login: 'alice', avatarUrl: '', htmlUrl: '' },
  status: 'open',
  isDraft: false,
  baseBranch: 'main',
  headBranch: 'feat/test',
  headSha: 'sha7',
  additions: 10,
  deletions: 4,
  changedFiles: 2,
  mergeability: 'mergeable',
  mergeStateStatus: 'clean',
  autoMergeMethod: '',
  checksStatus: 'failed',
  reviewStatus: 'approved',
  unresolvedThreadCount: 1,
  commentCount: 2,
  labels: [],
  assignees: [],
  requestedReviewers: [],
  createdAt: '2026-12-10T09:00:00.000Z',
  updatedAt: '2026-12-10T12:00:00.000Z',
};

describe('pull-request-detail-logic', () => {
  it('merges and filters conversation items chronologically', () => {
    const comments: GitHubComment[] = [
      { id: 1, nativeRef: 'C1', body: 'First', htmlUrl: '', createdAt: '2026-12-10T10:00:00.000Z' },
    ];
    const threads: GitHubReviewThread[] = [
      {
        nativeRef: 'T1',
        path: 'src/a.ts',
        line: 5,
        side: 'RIGHT',
        isResolved: false,
        isOutdated: false,
        comments: [
          {
            id: 2,
            nativeRef: 'RC1',
            body: 'Fix nit',
            htmlUrl: '',
            createdAt: '2026-12-10T10:05:00.000Z',
          },
        ],
      },
      {
        nativeRef: 'T2',
        path: 'src/b.ts',
        line: 9,
        side: 'RIGHT',
        isResolved: true,
        isOutdated: false,
        comments: [
          {
            id: 3,
            nativeRef: 'RC2',
            body: 'Done',
            htmlUrl: '',
            createdAt: '2026-12-10T10:02:00.000Z',
          },
        ],
      },
    ];
    const reviews: GitHubReview[] = [
      {
        id: 4,
        nativeRef: 'R1',
        decision: 'approved',
        body: 'LGTM',
        commitSha: 'sha7',
        htmlUrl: '',
        submittedAt: '2026-12-10T10:10:00.000Z',
      },
    ];

    expect(
      buildConversationItems(comments, threads, reviews, 'all').map((item) => item.id),
    ).toEqual(['comment:1', 'thread:T2', 'thread:T1', 'review:4']);
    expect(
      buildConversationItems(comments, threads, reviews, 'unresolved').map((item) => item.id),
    ).toEqual(['thread:T1']);
  });

  it('groups consecutive comments in timeline and summarizes checks & merge state', () => {
    const commits: GitHubPullRequestCommit[] = [
      {
        sha: 'abc1234',
        message: 'feat: add view',
        authorName: 'Alice',
        authorLogin: 'alice',
        htmlUrl: '',
        committedAt: '2026-12-10T09:30:00.000Z',
      },
    ];
    const comments: GitHubComment[] = [
      { id: 1, nativeRef: 'C1', body: 'One', htmlUrl: '', createdAt: '2026-12-10T10:00:00.000Z' },
      { id: 2, nativeRef: 'C2', body: 'Two', htmlUrl: '', createdAt: '2026-12-10T10:05:00.000Z' },
    ];
    const timeline = buildTimelineItems(pr, commits, comments, []);
    expect(timeline.map((item) => item.kind)).toEqual(['opened', 'commit', 'comment_group']);
    const group = timeline[2];
    expect(group?.kind === 'comment_group' && group.comments.length).toBe(2);

    const checks: GitHubCheckRun[] = [
      {
        kind: 'check_run',
        nativeRef: '1',
        jobId: 1,
        checkSuiteId: 10,
        name: 'Lint',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'success',
        detailsUrl: '',
      },
      {
        kind: 'check_run',
        nativeRef: '2',
        jobId: 2,
        checkSuiteId: 10,
        name: 'Test',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'failure',
        detailsUrl: '',
      },
    ];
    expect(summarizeChecks('failed', checks)).toMatchObject({
      total: 2,
      passed: 1,
      failed: 1,
    });
    expect(deriveMergeActionState(pr).canMerge).toBe(true);
    expect(deriveMergeActionState({ ...pr, isDraft: true })).toMatchObject({
      canMerge: false,
      reason: 'draft',
    });
  });
});
