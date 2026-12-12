import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  PullRequestCommentCard,
  PullRequestComposerBar,
  PullRequestReviewerList,
  PullRequestReviewThreadCard,
  PullRequestTimelineRow,
} from '../src/components';

const meta = {
  title: 'Pull Request/Summary and Timeline',
  component: PullRequestCommentCard,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof PullRequestCommentCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SummaryCards: Story = {
  args: {
    commentId: 1,
    author: { login: 'alice' },
    body: 'Thanks for splitting this into waves! :rocket:',
    createdAt: '2026-12-12T10:00:00.000Z',
    canModify: true,
    labels: {
      edit: 'Edit',
      delete: 'Delete',
      confirmDelete: 'Confirm delete',
      writeTab: 'Write',
      previewTab: 'Preview',
      save: 'Save',
      cancel: 'Cancel',
      placeholder: 'Leave a comment…',
      emptyPreview: 'Nothing to preview',
    },
  },
  render: (args) => (
    <div className="flex max-w-2xl flex-col gap-3">
      <PullRequestReviewerList
        reviewers={[
          { actor: { login: 'bob' }, verdict: 'approved', verdictLabel: 'Approved' },
          { actor: { login: 'carol' }, verdict: 'pending', verdictLabel: 'Pending' },
        ]}
        emptyLabel="No reviewers"
      />
      <PullRequestCommentCard {...args} />
      <PullRequestReviewThreadCard
        reviewThread={{
          nativeRef: 'RT_1',
          path: 'packages/ui/src/components/code-review/diff-patch.ts',
          line: 48,
          isResolved: false,
          isOutdated: false,
          comments: [
            {
              id: 1,
              author: { login: 'bob' },
              body: 'Could we guard empty patches early?',
              createdAt: '2026-12-12T10:05:00.000Z',
            },
          ],
        }}
        labels={{
          resolved: 'Resolved',
          outdated: 'Outdated',
          resolve: 'Resolve',
          unresolve: 'Unresolve',
          replyPlaceholder: 'Reply…',
          replyAction: 'Reply',
          showMoreReplies: (n) => `Show ${n} more replies`,
        }}
        onReply={() => true}
        onToggleResolved={() => true}
      />
      <PullRequestComposerBar
        commentBody=""
        reviewBody=""
        reviewEvent="approve"
        pendingCommentCount={1}
        labels={{
          commentMode: 'Comment',
          reviewMode: 'Review',
          commentPlaceholder: 'Leave a comment…',
          reviewPlaceholder: 'Leave a review summary…',
          submitComment: 'Comment',
          submitReview: 'Submit review',
          approve: 'Approve',
          requestChanges: 'Request changes',
          commentOnly: 'Comment',
          pendingCountLabel: '1 pending comment',
        }}
        onCommentBodyChange={() => {}}
        onReviewBodyChange={() => {}}
        onReviewEventChange={() => {}}
        onSubmitComment={() => {}}
        onSubmitReview={() => {}}
      />
    </div>
  ),
};

export const TimelineRows = {
  render: () => (
    <div className="flex max-w-2xl flex-col gap-1">
      <PullRequestTimelineRow
        item={{
          kind: 'opened',
          id: 'open',
          timestamp: '2026-12-12T08:00:00.000Z',
          actor: { login: 'alice' },
          label: 'opened this pull request',
        }}
        copyLabel="Copy SHA"
        copiedLabel="Copied"
        openExternalLabel="Open commit"
      />
      <PullRequestTimelineRow
        item={{
          kind: 'commit',
          id: 'c1',
          timestamp: '2026-12-12T09:00:00.000Z',
          sha: 'abc1234def5678',
          message: 'feat(pull-request): add virtualized timeline',
          authorLabel: 'alice',
        }}
        copyLabel="Copy SHA"
        copiedLabel="Copied"
        openExternalLabel="Open commit"
      />
    </div>
  ),
};
