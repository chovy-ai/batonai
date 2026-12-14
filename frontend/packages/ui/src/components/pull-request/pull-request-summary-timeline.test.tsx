import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestCommentCard } from './pull-request-comment-card';
import { PullRequestComposerBar } from './pull-request-composer-bar';
import { PullRequestReviewThreadCard } from './pull-request-review-thread-card';
import { PullRequestReviewerList } from './pull-request-reviewer-list';
import { sectionCollapseAnchorScrollTop } from './pull-request-section-logic';
import { PullRequestTimelineRow } from './pull-request-timeline-row';

describe('PullRequest Summary & Timeline components', () => {
  it('computes sticky section collapse anchor scrollTop', () => {
    expect(
      sectionCollapseAnchorScrollTop({
        scrollTop: 500,
        viewportTop: 100,
        sectionTop: -120,
        headingTop: 100,
      }),
    ).toBe(280);
    expect(
      sectionCollapseAnchorScrollTop({
        scrollTop: 50,
        viewportTop: 100,
        sectionTop: 120,
        headingTop: 120,
      }),
    ).toBeNull();
  });

  it('renders comment markdown and allows inline edit', async () => {
    const onUpdate = vi.fn(() => true);
    const { container } = await renderUi(
      <PullRequestCommentCard
        commentId={10}
        author={{ login: 'alice' }}
        body="Looks good :tada:"
        canModify
        labels={{
          edit: 'Edit',
          delete: 'Delete',
          confirmDelete: 'Confirm delete',
          writeTab: 'Write',
          previewTab: 'Preview',
          save: 'Save',
          cancel: 'Cancel',
          placeholder: 'Comment…',
          emptyPreview: 'Nothing',
        }}
        onUpdate={onUpdate}
      />,
    );
    expect(container.textContent).toContain('Looks good');
    const editBtn = container.querySelector('button[aria-label="Edit"]') as HTMLButtonElement;
    await act(async () => {
      editBtn.click();
    });
    expect(container.querySelector('textarea')?.value).toBe('Looks good :tada:');
  });

  it('toggles resolve on review thread, expands reply on demand, and renders reviewer rings', async () => {
    const onToggleResolved = vi.fn(() => true);
    const { container } = await renderUi(
      <div>
        <PullRequestReviewerList
          reviewers={[
            {
              actor: { login: 'bob' },
              verdict: 'approved',
              outcome: 'approved',
              verdictLabel: 'Approved',
            },
          ]}
          emptyLabel="None"
        />
        <PullRequestReviewThreadCard
          reviewThread={{
            nativeRef: 'RT_1',
            path: 'src/app.ts',
            line: 12,
            isResolved: false,
            isOutdated: false,
            comments: [{ id: 1, author: { login: 'bob' }, body: 'Please rename this.' }],
          }}
          labels={{
            resolved: 'Resolved',
            outdated: 'Outdated',
            resolve: 'Resolve',
            unresolve: 'Unresolve',
            replyPlaceholder: 'Reply…',
            replyAction: 'Reply',
            showMoreReplies: (n) => `Show ${n} more`,
          }}
          onReply={() => true}
          onToggleResolved={onToggleResolved}
        />
      </div>,
    );
    expect(container.textContent).toContain('bob');
    expect(container.textContent).toContain('src/app.ts:12');
    expect(container.querySelector('textarea')).toBeNull();
    const resolveBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Resolve'),
    );
    resolveBtn?.click();
    expect(onToggleResolved).toHaveBeenCalledWith('RT_1', true);
  });

  it('opens floating composer popover and submits review with pending comments', async () => {
    const onSubmitReview = vi.fn(() => true);
    const { container } = await renderUi(
      <PullRequestComposerBar
        defaultOpen
        commentBody=""
        reviewBody="Ship it"
        reviewEvent="approve"
        pendingCommentCount={2}
        pendingComments={[
          { id: 'p1', path: 'src/a.ts', line: 10, body: 'Add null guard' },
          { id: 'p2', path: 'src/b.ts', line: 22, body: 'Extract helper' },
        ]}
        labels={{
          commentMode: 'Comment',
          reviewMode: 'Review',
          commentPlaceholder: 'Comment…',
          reviewPlaceholder: 'Review…',
          submitComment: 'Comment',
          submitReview: 'Submit review',
          approve: 'Approve',
          requestChanges: 'Request changes',
          commentOnly: 'Comment',
        }}
        onCommentBodyChange={() => {}}
        onReviewBodyChange={() => {}}
        onReviewEventChange={() => {}}
        onSubmitComment={() => true}
        onSubmitReview={onSubmitReview}
      />,
    );
    expect(container.textContent).toContain('2');
    const submitBtn = [...document.body.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Submit review'),
    );
    await act(async () => {
      submitBtn?.click();
    });
    expect(onSubmitReview).toHaveBeenCalledTimes(1);
  });

  it('keeps single-comment timeline conversation group collapsed by default', async () => {
    const { container } = await renderUi(
      <PullRequestTimelineRow
        scopeKey="pr-1"
        item={{
          kind: 'comment_group',
          id: 'cg-1',
          timestamp: '2026-12-12T10:00:00.000Z',
          entries: [
            {
              id: 'c1',
              commentId: 1,
              kind: 'comment',
              actor: { login: 'alice' },
              body: 'Hidden until expanded',
              timestamp: '2026-12-12T10:00:00.000Z',
            },
          ],
        }}
      />,
    );
    expect(container.textContent).toContain('1 comment');
    expect(container.textContent).not.toContain('Hidden until expanded');
  });
});
