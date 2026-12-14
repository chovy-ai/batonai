import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  Button,
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuTrigger,
  PullRequestActivityUnavailable,
  PullRequestCommentCard,
  type PullRequestCommentCardLabels,
  PullRequestComposerBar,
  type PullRequestComposerBarLabels,
  PullRequestConversationGhost,
  PullRequestDetailTabBar,
  PullRequestDetailTimelineControls,
  PullRequestEditButton,
  PullRequestLabelChip,
  PullRequestLabelPicker,
  PullRequestMarkdown,
  PullRequestMarkdownEditor,
  PullRequestMetaRow,
  PullRequestReviewCard,
  PullRequestReviewerList,
  PullRequestReviewThreadCard,
  PullRequestSection,
  PullRequestSummaryChecks,
  PullRequestTimelineGhost,
  PullRequestTimelineList,
  type PullRequestTimelineRowItem,
} from '../src/components';
import { ArrowDownUp, ListFilter, RotateCw, Tag, Users } from '../src/icons';

const COMMENT_LABELS: PullRequestCommentCardLabels = {
  edit: 'Edit',
  delete: 'Delete',
  confirmDelete: 'Confirm delete',
  writeTab: 'Write',
  previewTab: 'Preview',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  placeholder: 'Leave a comment…',
  emptyPreview: 'Nothing to preview.',
  showFullComment: 'Show full comment',
  showLess: 'Show less',
  openOnHost: 'Open comment on host',
  openProfile: 'Open profile',
  edited: 'edited',
  outdated: 'Outdated',
};

const THREAD_LABELS = {
  resolved: 'Resolved',
  outdated: 'Outdated',
  resolve: 'Resolve',
  unresolve: 'Unresolve',
  replyPlaceholder: 'Reply to this review thread…',
  replyAction: 'Reply',
  cancel: 'Cancel',
  writeTab: 'Write',
  previewTab: 'Preview',
  emptyPreview: 'Nothing to preview.',
  replyCount: (count: number) => `${count} ${count === 1 ? 'reply' : 'replies'}`,
  showMoreReplies: (count: number) => `Show ${count} more replies`,
  commentCard: COMMENT_LABELS,
};

const COMPOSER_LABELS: PullRequestComposerBarLabels = {
  commentMode: 'Comment',
  reviewMode: 'Review',
  reviewModeWithCount: (count) => `Review (${count})`,
  commentPlaceholder: 'Leave a comment',
  reviewPlaceholder: 'Summarize your review or add line comments',
  reviewPlaceholderOptional: 'Summarize your review (optional)',
  submitComment: 'Comment',
  posting: 'Posting…',
  submitReview: 'Submit review',
  submitting: 'Submitting…',
  approve: 'Approve',
  requestChanges: 'Request changes',
  commentOnly: 'Comment',
  verdictAriaLabel: 'Review verdict',
  closeWithComment: 'Close with comment',
  confirmClose: 'Confirm close?',
  closing: 'Closing…',
  reopenWithComment: 'Reopen with comment',
  reopening: 'Reopening…',
  discardPending: 'Discard pending line comments',
  removePendingAria: 'Remove pending comment',
  closeComposer: 'Close composer',
  triggerAriaLabel: 'Comment or review pull request',
  modeAriaLabel: 'Composer mode',
};

const SAMPLE_LABELS = [
  { name: 'bug', color: 'd73a4a', description: "Something isn't working" },
  { name: 'enhancement', color: '0e8a16', description: 'New feature or request' },
  { name: 'ui-parity', color: '1d76db', description: 'Visual and interaction alignment' },
  { name: 'documentation', color: '0075ca', description: 'Improvements to docs' },
];

const SAMPLE_CHECKS = [
  {
    id: 'c1',
    name: 'CI / typecheck',
    status: 'passed' as const,
    statusText: 'Passing',
    detailsUrl: 'https://github.com/chovy-ai/batonai/actions/runs/1',
    jobId: 101,
  },
  {
    id: 'c2',
    name: 'CI / unit-tests (packages/ui)',
    status: 'failed' as const,
    statusText: 'Failing',
    detailsUrl: 'https://github.com/chovy-ai/batonai/actions/runs/2',
    jobId: 102,
  },
  {
    id: 'c3',
    name: 'CI / storybook-visual',
    status: 'running' as const,
    statusText: 'Running',
    detailsUrl: 'https://github.com/chovy-ai/batonai/actions/runs/3',
    jobId: 103,
  },
  {
    id: 'c4',
    name: 'CI / windows-package',
    status: 'skipped' as const,
    statusText: 'Skipped',
  },
];

const LONG_COMMENT_BODY = [
  '### Detailed verification notes',
  '',
  'I audited every interaction in the summary and timeline tabs and verified the following edge cases:',
  '',
  '1. Sticky collapsible sections compute the collapse anchor scrollTop before paint so collapsing a long section never jumps the viewport.',
  '2. Overlapping reviewer avatars show semantic verdict rings and corner badges, with stale verdicts dimmed after new commits arrive.',
  '3. Label picker uses the Combobox search popup without a manual Apply button, diffing and saving automatically on close.',
  '4. Description checkboxes update optimistically via a local draft and roll back cleanly with an error toast when a save fails.',
  '5. Long comments clip cleanly at 240 pixels with a bottom gradient fade into the background surface and expand on click or focus.',
  '6. Review threads collapse into single-line summaries when resolved, while active threads show indented reply cards.',
  '7. Floating glass composer button persists across Summary, Timeline, and Code tabs with pending count badge and segmented switcher.',
  '',
  '```ts',
  'export function verifyParity(score: number): boolean {',
  '  return score >= 100;',
  '}',
  '```',
  '',
  'Everything looks solid for ship!',
].join('\n');

const TIMELINE_ITEMS: readonly PullRequestTimelineRowItem[] = [
  {
    kind: 'merged',
    id: 'merged:42',
    timestamp: '2026-12-12T15:30:00.000Z',
    actor: { login: 'alice' },
    label: 'merged this pull request',
  },
  {
    kind: 'review',
    id: 'rev:2',
    timestamp: '2026-12-12T14:50:00.000Z',
    actor: { login: 'bob' },
    outcome: 'approved',
    verdictLabel: 'Approved',
    stale: false,
    body: 'Verified all sticky scroll anchors and light/dark contrast. Ready to merge!',
    htmlUrl: 'https://github.com/chovy-ai/batonai/pull/42#pullrequestreview-2',
  },
  {
    kind: 'review_thread',
    id: 'thread:RT_1',
    timestamp: '2026-12-12T13:15:00.000Z',
    nativeRef: 'RT_1',
    path: 'packages/ui/src/components/pull-request/pull-request-section.tsx',
    line: 48,
    isResolved: false,
    isOutdated: false,
    root: {
      id: 'tc:1',
      kind: 'comment',
      actor: { login: 'carol' },
      body: 'Could we guard `sectionCollapseAnchorScrollTop` when `sectionTop >= viewportTop`?',
      timestamp: '2026-12-12T13:15:00.000Z',
      htmlUrl: 'https://github.com/chovy-ai/batonai/pull/42#discussion_r1',
    },
    replies: [
      {
        id: 'tc:2',
        kind: 'comment',
        actor: { login: 'alice' },
        body: 'Good catch — returning `null` when the section has not scrolled past the viewport.',
        timestamp: '2026-12-12T13:25:00.000Z',
        htmlUrl: 'https://github.com/chovy-ai/batonai/pull/42#discussion_r2',
      },
    ],
  },
  {
    kind: 'review_thread',
    id: 'thread:RT_2',
    timestamp: '2026-12-12T12:10:00.000Z',
    nativeRef: 'RT_2',
    path: 'packages/ui/src/components/pull-request/pull-request-comment-body.tsx',
    line: 19,
    isResolved: true,
    isOutdated: true,
    root: {
      id: 'tc:3',
      kind: 'comment',
      actor: { login: 'dave' },
      body: 'Disconnect `ResizeObserver` on cleanup.',
      timestamp: '2026-12-12T12:10:00.000Z',
    },
    replies: [
      {
        id: 'tc:4',
        kind: 'comment',
        actor: { login: 'alice' },
        body: 'Done in latest push.',
        timestamp: '2026-12-12T12:18:00.000Z',
      },
    ],
  },
  {
    kind: 'comment_group',
    id: 'cg:1',
    timestamp: '2026-12-12T11:40:00.000Z',
    entries: [
      {
        id: 'c:10',
        commentId: 10,
        kind: 'comment',
        actor: { login: 'alice' },
        body: 'Rebased onto latest `main` and updated snapshots for #42.',
        timestamp: '2026-12-12T11:40:00.000Z',
        htmlUrl: 'https://github.com/chovy-ai/batonai/pull/42#issuecomment-10',
        canEdit: true,
      },
      {
        id: 'r:11',
        kind: 'review',
        actor: { login: 'bob' },
        body: 'Left two inline notes on the Code tab.',
        timestamp: '2026-12-12T11:45:00.000Z',
        reviewStateLabel: 'Commented',
      },
    ],
  },
  {
    kind: 'commit',
    id: 'commit:a1b2c3d',
    timestamp: '2026-12-12T11:00:00.000Z',
    sha: 'a1b2c3d4e5f678901234567890abcdef12345678',
    message: 'feat(ui): align PR summary, floating composer, and timeline',
    author: { login: 'alice' },
    authorLabel: 'alice',
    additions: 284,
    deletions: 91,
    htmlUrl: 'https://github.com/chovy-ai/batonai/commit/a1b2c3d',
  },
  {
    kind: 'review',
    id: 'rev:1',
    timestamp: '2026-12-12T09:30:00.000Z',
    actor: { login: 'carol' },
    outcome: 'changes-requested',
    verdictLabel: 'Changes requested',
    stale: true,
    staleLabel: 'Changes requested earlier changes',
    body: 'Please wire the IME guard on `⌘Enter` in the markdown editor.',
  },
  {
    kind: 'opened',
    id: 'opened:42',
    timestamp: '2026-12-12T08:00:00.000Z',
    actor: { login: 'alice' },
    label: 'opened this pull request',
  },
];

const meta = {
  title: 'Pull Request/Summary and Timeline',
  component: PullRequestCommentCard,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PullRequestCommentCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SummaryFullView: Story = {
  args: {
    commentId: 1,
    author: { login: 'alice' },
    body: 'Thanks for splitting this into waves! :rocket:',
    createdAt: '2026-12-12T10:00:00.000Z',
    canModify: true,
    labels: COMMENT_LABELS,
  },
  render: () => {
    const [selectedLabels, setSelectedLabels] = useState(['enhancement', 'ui-parity']);
    const [showBots, setShowBots] = useState(false);
    const [showResolved, setShowResolved] = useState(false);
    const [order, setOrder] = useState<'newest' | 'oldest'>('newest');
    const [commentBody, setCommentBody] = useState('');
    const [reviewBody, setReviewBody] = useState('');
    const [reviewEvent, setReviewEvent] = useState<'approve' | 'request_changes' | 'comment'>(
      'comment',
    );
    const activeLabels = SAMPLE_LABELS.filter((item) => selectedLabels.includes(item.name));

    return (
      <div className="relative mx-auto flex h-[760px] max-w-3xl flex-col overflow-hidden border border-border bg-background">
        <div
          data-pull-request-summary-scroll=""
          className="h-full overflow-y-auto pb-16 outline-none"
        >
          <section className="px-4 pt-2.5 pb-1">
            <div className="space-y-2">
              <PullRequestMetaRow
                icon={<Users aria-hidden className="size-3.5" />}
                label="Reviewers"
              >
                <PullRequestReviewerList
                  reviewers={[
                    {
                      actor: { login: 'bob' },
                      verdict: 'approved',
                      outcome: 'approved',
                      verdictLabel: 'Approved',
                    },
                    {
                      actor: { login: 'carol' },
                      verdict: 'changes_requested',
                      outcome: 'changes-requested',
                      stale: true,
                      verdictLabel: 'Changes requested earlier changes',
                    },
                    {
                      actor: { login: 'dave' },
                      verdict: 'pending',
                      outcome: null,
                      verdictLabel: 'Pending',
                    },
                  ]}
                  emptyLabel="None"
                />
              </PullRequestMetaRow>
              <PullRequestMetaRow icon={<Tag aria-hidden className="size-3.5" />} label="Labels">
                <span className="flex min-w-0 flex-wrap items-center gap-1">
                  {activeLabels.map((label) => (
                    <PullRequestLabelChip
                      key={label.name}
                      label={label}
                      size="default"
                      className="max-w-48"
                      focusable
                    />
                  ))}
                  <PullRequestLabelPicker
                    availableLabels={SAMPLE_LABELS}
                    selectedNames={selectedLabels}
                    labels={{
                      trigger: 'Edit labels',
                      searchPlaceholder: 'Search labels…',
                      empty: 'This repository has no labels.',
                      noMatch: 'No label matches that.',
                      appliedAria: 'Applied',
                    }}
                    onApply={(next) => setSelectedLabels([...next])}
                  />
                </span>
              </PullRequestMetaRow>
            </div>
          </section>

          <PullRequestSection openKey="story:v3-1:desc" name="description" title="Description">
            <div className="group flex items-start gap-1">
              <PullRequestMarkdown
                className="min-w-0 flex-1"
                repoBaseUrl="https://github.com/chovy-ai/batonai"
                text={[
                  'Aligns the PR Summary, floating glass Composer, and Timeline tabs for #42.',
                  '',
                  '- [x] Flat borderless sections with sticky headings',
                  '- [ ] Run visual parity verification in Light & Dark themes',
                  '',
                  '<details><summary>Implementation details</summary>',
                  '',
                  'Uses semantic tokens and virtualized lists throughout.',
                  '',
                  '</details>',
                ].join('\n')}
                onToggleTask={() => {}}
              />
              <PullRequestEditButton aria-label="Edit description" onClick={() => {}} />
            </div>
          </PullRequestSection>

          <PullRequestSection
            openKey="story:v3-1:checks"
            name="checks"
            title="Checks"
            defaultOpen={false}
          >
            <PullRequestSummaryChecks
              checks={SAMPLE_CHECKS}
              emptyLabel="No checks reported."
              viewLogLabel="View log"
              onViewLog={() => {}}
              onOpenDetails={() => {}}
            />
          </PullRequestSection>

          <PullRequestSection
            openKey="story:v3-1:comments"
            name="comments"
            title="Comments (4)"
            actions={
              <div className="flex shrink-0 items-center gap-1">
                <Menu>
                  <MenuTrigger
                    render={<Button size="xs" variant="ghost-muted" />}
                    aria-label="Filter comments: 2 hidden"
                  >
                    <ListFilter aria-hidden className="size-3" />
                    <span>2 hidden</span>
                  </MenuTrigger>
                  <MenuPopup align="end">
                    <MenuGroup>
                      <MenuGroupLabel>Show</MenuGroupLabel>
                      <MenuCheckboxItem
                        checked={showBots}
                        closeOnClick={false}
                        onCheckedChange={setShowBots}
                      >
                        Bot comments
                      </MenuCheckboxItem>
                      <MenuCheckboxItem
                        checked={showResolved}
                        closeOnClick={false}
                        onCheckedChange={setShowResolved}
                      >
                        Resolved or dismissed
                      </MenuCheckboxItem>
                    </MenuGroup>
                  </MenuPopup>
                </Menu>
                <Button
                  size="xs"
                  variant="ghost-muted"
                  onClick={() => setOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
                >
                  <ArrowDownUp aria-hidden className="size-3" />
                  <span>{order === 'newest' ? 'Newest first' : 'Oldest first'}</span>
                </Button>
              </div>
            }
          >
            <div className="space-y-3">
              <PullRequestCommentCard
                commentId={1}
                scopeKey="story:v3-1"
                author={{ login: 'alice', htmlUrl: 'https://github.com/alice' }}
                body="Thanks for splitting this into waves! Fixed #42 and added tests :rocket:"
                createdAt="2026-12-12T10:00:00.000Z"
                updatedAt="2026-12-12T10:15:00.000Z"
                htmlUrl="https://github.com/chovy-ai/batonai/pull/42#issuecomment-1"
                repoBaseUrl="https://github.com/chovy-ai/batonai"
                canModify
                labels={COMMENT_LABELS}
                onUpdate={() => true}
                onDelete={() => true}
              />
              <PullRequestReviewCard
                reviewId={2}
                scopeKey="story:v3-1"
                author={{ login: 'bob' }}
                state="APPROVED"
                verdictLabel="Approved"
                body="Clean structure and crisp visual hierarchy."
                submittedAt="2026-12-12T11:20:00.000Z"
                labels={COMMENT_LABELS}
              />
              <PullRequestReviewThreadCard
                scopeKey="story:v3-1"
                reviewThread={{
                  nativeRef: 'RT_1',
                  path: 'packages/ui/src/components/code-review/diff-patch.ts',
                  line: 48,
                  isResolved: false,
                  isOutdated: false,
                  comments: [
                    {
                      id: 11,
                      author: { login: 'carol' },
                      body: 'Could we guard empty patches early?',
                      createdAt: '2026-12-12T10:05:00.000Z',
                    },
                    {
                      id: 12,
                      author: { login: 'alice' },
                      body: 'Good catch! Added an early return.',
                      createdAt: '2026-12-12T10:12:00.000Z',
                    },
                  ],
                }}
                labels={THREAD_LABELS}
                onReply={() => true}
                onToggleResolved={() => true}
              />
            </div>
          </PullRequestSection>
        </div>
        <div className="absolute right-4 bottom-3 z-20">
          <PullRequestComposerBar
            scopeKey="story:v3-1"
            commentBody={commentBody}
            reviewBody={reviewBody}
            reviewEvent={reviewEvent}
            pendingCommentCount={2}
            pendingComments={[
              { id: 'p1', path: 'src/summary.tsx', line: 42, body: 'Verify scroll anchor' },
              { id: 'p2', path: 'src/timeline.tsx', line: 88, body: 'Keep single group collapsed' },
            ]}
            followUpAction="close"
            labels={COMPOSER_LABELS}
            onCommentBodyChange={setCommentBody}
            onReviewBodyChange={setReviewBody}
            onReviewEventChange={setReviewEvent}
            onSubmitComment={() => true}
            onSubmitReview={() => true}
          />
        </div>
      </div>
    );
  },
};

export const LabelPickerOpen = {
  render: () => {
    const [selected, setSelected] = useState(['enhancement', 'ui-parity']);
    return (
      <div className="min-h-[380px] bg-background p-6">
        <PullRequestMetaRow icon={<Tag aria-hidden className="size-3.5" />} label="Labels">
          <span className="flex min-w-0 flex-wrap items-center gap-1">
            {SAMPLE_LABELS.filter((l) => selected.includes(l.name)).map((label) => (
              <PullRequestLabelChip
                key={label.name}
                label={label}
                size="default"
                className="max-w-48"
                focusable
              />
            ))}
            <PullRequestLabelPicker
              availableLabels={SAMPLE_LABELS}
              selectedNames={selected}
              labels={{
                trigger: 'Edit labels',
                searchPlaceholder: 'Search labels…',
                empty: 'This repository has no labels.',
                noMatch: 'No label matches that.',
                appliedAria: 'Applied',
              }}
              onApply={(next) => setSelected([...next])}
            />
          </span>
        </PullRequestMetaRow>
      </div>
    );
  },
};

export const DescriptionEditing = {
  render: () => {
    const [draft, setDraft] = useState(
      '### Summary\n\n- [x] Migrate label picker to Combobox\n- [ ] Capture Light & Dark screenshots for #42',
    );
    return (
      <div className="mx-auto max-w-2xl space-y-6 bg-background p-6">
        <PullRequestSection openKey="story:v3-3:edit" title="Description (Editing)" defaultOpen>
          <PullRequestMarkdownEditor
            value={draft}
            repoBaseUrl="https://github.com/chovy-ai/batonai"
            minRows={6}
            labels={{
              writeTab: 'Write',
              previewTab: 'Preview',
              placeholder: 'Describe this pull request',
              emptyPreview: 'Nothing to preview.',
              submit: 'Save',
              saving: 'Saving…',
              cancel: 'Cancel',
            }}
            onChange={setDraft}
            onSubmit={() => {}}
            onCancel={() => {}}
          />
        </PullRequestSection>
        <PullRequestSection openKey="story:v3-3:empty" title="Description (Empty)" defaultOpen>
          <div className="group flex items-start gap-1">
            <p className="min-w-0 flex-1 text-sm italic text-muted-foreground">
              No description provided.
            </p>
            <PullRequestEditButton aria-label="Edit description" onClick={() => {}} />
          </div>
        </PullRequestSection>
      </div>
    );
  },
};

export const ChecksExpanded = {
  render: () => (
    <div className="mx-auto max-w-2xl bg-background py-2">
      <PullRequestSection
        openKey="story:v3-4:checks"
        name="checks"
        title="Checks"
        defaultOpen
        actions={
          <Button size="xs" variant="ghost-muted" onClick={() => {}}>
            <RotateCw aria-hidden className="size-3" />
            <span>Rerun failed checks</span>
          </Button>
        }
      >
        <PullRequestSummaryChecks
          checks={SAMPLE_CHECKS}
          emptyLabel="No checks reported."
          viewLogLabel="View log"
          onViewLog={() => {}}
          onOpenDetails={() => {}}
        />
      </PullRequestSection>
    </div>
  ),
};

export const CommentBodyLongFade = {
  render: () => (
    <div className="mx-auto max-w-2xl bg-background p-6">
      <PullRequestCommentCard
        commentId={99}
        scopeKey="story:v3-5"
        author={{ login: 'alice', htmlUrl: 'https://github.com/alice' }}
        body={LONG_COMMENT_BODY}
        createdAt="2026-12-12T10:00:00.000Z"
        updatedAt="2026-12-12T10:25:00.000Z"
        htmlUrl="https://github.com/chovy-ai/batonai/pull/42#issuecomment-99"
        canModify
        labels={COMMENT_LABELS}
        onUpdate={() => true}
        onDelete={() => true}
      />
    </div>
  ),
};

export const ReviewAndThreadCards = {
  render: () => (
    <div className="mx-auto max-w-2xl space-y-3 bg-background p-6">
      <PullRequestReviewCard
        reviewId={21}
        scopeKey="story:v3-6"
        author={{ login: 'bob' }}
        state="APPROVED"
        verdictLabel="Approved"
        body="Looks great, ships cleanly."
        submittedAt="2026-12-12T11:00:00.000Z"
        labels={COMMENT_LABELS}
      />
      <PullRequestReviewCard
        reviewId={22}
        scopeKey="story:v3-6"
        author={{ login: 'carol' }}
        state="CHANGES_REQUESTED"
        verdictLabel="Changes requested"
        body="Please add a unit test for the empty comment body case."
        submittedAt="2026-12-12T11:10:00.000Z"
        labels={COMMENT_LABELS}
      />
      <PullRequestReviewCard
        reviewId={23}
        scopeKey="story:v3-6"
        author={{ login: 'dave' }}
        state="DISMISSED"
        verdictLabel="Review dismissed"
        dismissedLabel="Review dismissed"
        body="Stale objection from before the refactor — resolved in commit 2."
        submittedAt="2026-12-12T09:15:00.000Z"
        labels={COMMENT_LABELS}
      />
      <PullRequestReviewThreadCard
        scopeKey="story:v3-6"
        reviewThread={{
          nativeRef: 'RT_OPEN',
          path: 'packages/ui/src/components/pull-request/pull-request-composer-bar.tsx',
          line: 92,
          isResolved: false,
          isOutdated: false,
          comments: [
            {
              id: 31,
              author: { login: 'carol' },
              body: 'Keep both forms mounted so switching tabs preserves the draft.',
              createdAt: '2026-12-12T11:30:00.000Z',
            },
            {
              id: 32,
              author: { login: 'alice' },
              body: 'Done — using `hidden={mode !== ...}` inside `PopoverPopup keepMounted`.',
              createdAt: '2026-12-12T11:35:00.000Z',
            },
          ],
        }}
        labels={THREAD_LABELS}
        onReply={() => true}
        onToggleResolved={() => true}
      />
      <PullRequestReviewThreadCard
        scopeKey="story:v3-6"
        reviewThread={{
          nativeRef: 'RT_RESOLVED',
          path: 'packages/ui/src/components/pull-request/pull-request-section.tsx',
          line: 44,
          isResolved: true,
          isOutdated: true,
          comments: [
            {
              id: 41,
              author: { login: 'bob' },
              body: 'Make sure the sticky header stays opaque in dark mode.',
              createdAt: '2026-12-12T08:40:00.000Z',
            },
            {
              id: 42,
              author: { login: 'alice' },
              body: 'Added `bg-background` directly on the sticky bar.',
              createdAt: '2026-12-12T08:50:00.000Z',
            },
          ],
        }}
        labels={THREAD_LABELS}
        onReply={() => true}
        onToggleResolved={() => true}
      />
    </div>
  ),
};

export const ComposerCommentMode = {
  render: () => {
    const [commentBody, setCommentBody] = useState('Closing after merging the follow-up PR.');
    const [reviewBody, setReviewBody] = useState('');
    const [reviewEvent, setReviewEvent] = useState<'approve' | 'request_changes' | 'comment'>(
      'comment',
    );
    return (
      <div className="relative h-[420px] w-full bg-background">
        <div className="absolute right-4 bottom-3 z-20">
          <PullRequestComposerBar
            defaultOpen
            scopeKey="story:v3-7"
            commentBody={commentBody}
            reviewBody={reviewBody}
            reviewEvent={reviewEvent}
            pendingCommentCount={0}
            followUpAction="close"
            labels={COMPOSER_LABELS}
            onCommentBodyChange={setCommentBody}
            onReviewBodyChange={setReviewBody}
            onReviewEventChange={setReviewEvent}
            onSubmitComment={() => true}
            onCommentAction={() => true}
            onSubmitReview={() => true}
          />
        </div>
      </div>
    );
  },
};

export const ComposerReviewMode = {
  render: () => {
    const [commentBody, setCommentBody] = useState('');
    const [reviewBody, setReviewBody] = useState('Great progress — two small nits inline.');
    const [reviewEvent, setReviewEvent] = useState<'approve' | 'request_changes' | 'comment'>(
      'request_changes',
    );
    const [pending, setPending] = useState([
      {
        id: 'p1',
        path: 'packages/ui/src/components/pull-request/pull-request-section.tsx',
        line: 52,
        body: 'Return null when heading is not pinned.',
      },
      {
        id: 'p2',
        path: 'packages/ui/src/components/pull-request/pull-request-label-picker.tsx',
        line: 88,
        body: 'Cancel item-press close so users can toggle multiple labels.',
      },
    ]);
    return (
      <div className="relative h-[480px] w-full bg-background">
        <div className="absolute right-4 bottom-3 z-20">
          <PullRequestComposerBar
            defaultOpen
            scopeKey="story:v3-8"
            commentBody={commentBody}
            reviewBody={reviewBody}
            reviewEvent={reviewEvent}
            pendingCommentCount={pending.length}
            pendingComments={pending}
            followUpAction="close"
            labels={COMPOSER_LABELS}
            onCommentBodyChange={setCommentBody}
            onReviewBodyChange={setReviewBody}
            onReviewEventChange={setReviewEvent}
            onRemovePendingComment={(id) => setPending((prev) => prev.filter((p) => p.id !== id))}
            onClearPendingComments={() => setPending([])}
            onSubmitComment={() => true}
            onSubmitReview={() => true}
          />
        </div>
      </div>
    );
  },
};

export const TimelineFullView = {
  render: () => {
    const [order, setOrder] = useState<'newest' | 'oldest'>('newest');
    const ordered = order === 'newest' ? TIMELINE_ITEMS : TIMELINE_ITEMS.toReversed();
    return (
      <div className="mx-auto flex h-[760px] max-w-4xl flex-col overflow-hidden border border-border bg-background">
        <PullRequestDetailTabBar
          tabs={[
            { id: 'summary', label: 'Summary' },
            { id: 'timeline', label: 'Timeline' },
            { id: 'code', label: 'Code' },
          ]}
          value="timeline"
          ariaLabel="Pull request tabs"
          onValueChange={() => {}}
        >
          <PullRequestDetailTimelineControls
            commentCount={6}
            commitCount={1}
            approvalCount={1}
            order={order}
            newestLabel="Newest first"
            oldestLabel="Oldest first"
            toggleAriaLabel="Toggle activity order"
            onToggleOrder={() => setOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
          />
        </PullRequestDetailTabBar>
        <div className="flex min-h-0 flex-1 flex-col">
          <PullRequestTimelineList
            items={ordered}
            scrollKey={`story:v3-9:${order}`}
            scopeKey="story:v3-9"
            repoBaseUrl="https://github.com/chovy-ai/batonai"
            emptyLabel="No activity yet."
            onToggleResolved={() => true}
            onUpdateComment={() => true}
            onOpenExternal={() => {}}
          />
        </div>
      </div>
    );
  },
};

export const ActivityStates = {
  render: () => (
    <div className="mx-auto max-w-3xl space-y-6 bg-background p-6">
      <section className="space-y-2 rounded-lg border border-border/60 p-4">
        <h3 className="text-xs font-medium text-muted-foreground">
          Conversation Ghost & Truncated Banner
        </h3>
        <p className="rounded-md border border-warning/30 bg-warning-surface px-2 py-1.5 text-xs">
          This conversation is only partially loaded. 100 comments are loaded; open it on GitHub to
          read the rest.
        </p>
        <PullRequestConversationGhost />
      </section>
      <section className="space-y-2 rounded-lg border border-border/60 p-4">
        <h3 className="text-xs font-medium text-muted-foreground">
          Activity Unavailable (Compact)
        </h3>
        <PullRequestActivityUnavailable
          compact
          title="Could not load pull request activity"
          error="GitHub GraphQL rate limit exceeded. Try again in a moment."
          retryLabel="Retry"
          onRetry={() => {}}
        />
      </section>
      <section className="space-y-2 rounded-lg border border-border/60 p-4">
        <h3 className="text-xs font-medium text-muted-foreground">Timeline Ghost</h3>
        <PullRequestTimelineGhost rows={4} />
      </section>
    </div>
  ),
};
