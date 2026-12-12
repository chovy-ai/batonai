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
  canEditPullRequestTitle,
  classifyCheckStatus,
  deriveBaseFreshness,
  deriveMergeActionState,
  groupPullRequestChecks,
  resolvePullRequestPrimaryControl,
  resolvePullRequestViewerReview,
  resolveUnseenHeadSha,
  seenPullRequestHead,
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

  it('resolves primary control across merged, closed, conflicting, draft, auto-merge, and merge states', () => {
    const passing = summarizeChecks('passed', [
      {
        kind: 'check_run',
        nativeRef: '1',
        jobId: 1,
        checkSuiteId: 1,
        name: 'CI',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'success',
        detailsUrl: '',
      },
    ]);
    const failing = summarizeChecks('failed', [
      {
        kind: 'check_run',
        nativeRef: '2',
        jobId: 2,
        checkSuiteId: 1,
        name: 'Test',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'failure',
        detailsUrl: '',
      },
    ]);

    expect(
      resolvePullRequestPrimaryControl({ pr: { ...pr, status: 'merged' }, checksSummary: passing }),
    ).toBe('merged');
    expect(
      resolvePullRequestPrimaryControl({ pr: { ...pr, status: 'closed' }, checksSummary: passing }),
    ).toBe('closed');
    expect(
      resolvePullRequestPrimaryControl({
        pr: { ...pr, mergeability: 'conflicting' },
        checksSummary: passing,
      }),
    ).toBe('resolve');
    expect(
      resolvePullRequestPrimaryControl({ pr: { ...pr, isDraft: true }, checksSummary: passing }),
    ).toBe('ready');
    expect(
      resolvePullRequestPrimaryControl({
        pr: { ...pr, autoMergeMethod: 'squash' },
        checksSummary: failing,
      }),
    ).toBe('auto-merge-armed');
    expect(resolvePullRequestPrimaryControl({ pr, checksSummary: failing })).toBe(
      'enable-auto-merge',
    );
    expect(resolvePullRequestPrimaryControl({ pr, checksSummary: passing })).toBe('merge');
  });

  it('classifies 7 check statuses, groups checks, and handles viewer review, title permission, freshness, and unseen head sha', () => {
    const checks: GitHubCheckRun[] = [
      {
        kind: 'check_run',
        nativeRef: '1',
        jobId: 1,
        checkSuiteId: 1,
        name: 'fail',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'failure',
        detailsUrl: '',
      },
      {
        kind: 'check_run',
        nativeRef: '2',
        jobId: 2,
        checkSuiteId: 1,
        name: 'approval',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'action_required',
        detailsUrl: '',
      },
      {
        kind: 'check_run',
        nativeRef: '3',
        jobId: 3,
        checkSuiteId: 1,
        name: 'build',
        workflowName: 'CI',
        status: 'in_progress',
        conclusion: '',
        detailsUrl: '',
      },
      {
        kind: 'check_run',
        nativeRef: '4',
        jobId: 4,
        checkSuiteId: 1,
        name: 'skipped-job',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'skipped',
        detailsUrl: '',
      },
      {
        kind: 'check_run',
        nativeRef: '5',
        jobId: 5,
        checkSuiteId: 1,
        name: 'neutral-job',
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'neutral',
        detailsUrl: '',
      },
    ];
    expect(checks.map(classifyCheckStatus)).toEqual([
      'failure',
      'action-required',
      'pending',
      'skipped',
      'neutral',
    ]);
    const grouped = groupPullRequestChecks(checks);
    expect(grouped.attention).toHaveLength(2);
    expect(grouped.running).toHaveLength(1);
    expect(grouped.completed).toHaveLength(2);

    const reviewerApproved: GitHubReview[] = [
      {
        id: 10,
        nativeRef: 'R10',
        author: { login: 'bob', avatarUrl: '', htmlUrl: '' },
        decision: 'APPROVED',
        body: '',
        commitSha: 'sha7',
        htmlUrl: '',
        submittedAt: '2026-12-10T11:00:00.000Z',
      },
    ];
    expect(
      resolvePullRequestViewerReview({
        pr,
        viewerLogin: 'alice',
        reviews: reviewerApproved,
        commits: [],
      }),
    ).toBeNull();
    expect(
      resolvePullRequestViewerReview({
        pr,
        viewerLogin: 'bob',
        reviews: reviewerApproved,
        commits: [],
      }),
    ).toBe('approved');
    expect(
      resolvePullRequestViewerReview({
        pr,
        viewerLogin: 'bob',
        reviews: reviewerApproved,
        commits: [
          {
            sha: 'newer',
            message: 'fix',
            authorName: 'Alice',
            authorLogin: 'alice',
            htmlUrl: '',
            committedAt: '2026-12-10T12:00:00.000Z',
          },
        ],
      }),
    ).toBe('approve');

    expect(
      canEditPullRequestTitle(
        { ...pr, status: 'closed' },
        {
          host: 'github.com',
          owner: 'chovy-ai',
          repo: 'batonai',
          fullName: 'chovy-ai/batonai',
          nativeRef: 'R',
          defaultBranch: 'main',
          isPrivate: false,
          isArchived: false,
          htmlUrl: '',
          permissions: { admin: false, maintain: false, push: false, triage: false, pull: true },
        },
        'alice',
      ),
    ).toBe(true);

    expect(deriveBaseFreshness({ ...pr, mergeStateStatus: 'BEHIND' }, undefined)).toEqual({
      behindBy: null,
      canUpdate: true,
    });
    expect(seenPullRequestHead(undefined, 'sha-1')).toBe('sha-1');
    expect(seenPullRequestHead('sha-1', 'sha-2')).toBe('sha-1');
    expect(resolveUnseenHeadSha('sha-1', 'sha-2')).toBe('sha-2');
    expect(resolveUnseenHeadSha('sha-1', 'sha-1')).toBeUndefined();
  });
});
