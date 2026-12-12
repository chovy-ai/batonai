import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestCommentCard } from './pull-request-comment-card';
import { PullRequestComposerBar } from './pull-request-composer-bar';
import { PullRequestReviewThreadCard } from './pull-request-review-thread-card';
import { PullRequestReviewerList } from './pull-request-reviewer-list';

describe('PullRequestCommentCard & PullRequestReviewThreadCard', () => {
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

  it('toggles resolve on review thread and renders read-only reviewers', async () => {
    const onToggleResolved = vi.fn(() => true);
    const { container } = await renderUi(
      <div>
        <PullRequestReviewerList
          reviewers={[{ actor: { login: 'bob' }, verdict: 'approved', verdictLabel: 'Approved' }]}
          emptyLabel="No reviewers"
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
    const resolveBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Resolve'),
    );
    resolveBtn?.click();
    expect(onToggleResolved).toHaveBeenCalledWith('RT_1', true);
  });

  it('switches composer between comment and review mode', async () => {
    const onSubmitReview = vi.fn();
    const { container } = await renderUi(
      <PullRequestComposerBar
        commentBody=""
        reviewBody="Ship it"
        reviewEvent="approve"
        pendingCommentCount={2}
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
          pendingCountLabel: '2 pending comments',
        }}
        onCommentBodyChange={() => {}}
        onReviewBodyChange={() => {}}
        onReviewEventChange={() => {}}
        onSubmitComment={() => {}}
        onSubmitReview={onSubmitReview}
      />,
    );
    expect(container.textContent).toContain('2 pending comments');
    const submitBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Submit review'),
    );
    submitBtn?.click();
    expect(onSubmitReview).toHaveBeenCalledTimes(1);
  });
});
