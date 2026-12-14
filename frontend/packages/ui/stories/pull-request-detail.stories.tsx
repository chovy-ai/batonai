import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  PullRequestActionsMenu,
  PullRequestActorLabel,
  PullRequestApproveAction,
  PullRequestBaseBranch,
  PullRequestChangeBreakdownStat,
  PullRequestChecksPopover,
  PullRequestCopyableCode,
  PullRequestDetailCondensedRow,
  PullRequestDetailCrumbs,
  PullRequestDetailHeaderBody,
  PullRequestDetailHeaderFrame,
  PullRequestDetailSkeleton,
  PullRequestDetailTabBar,
  type PullRequestDetailTabId,
  PullRequestDetailTimelineControls,
  PullRequestJobLogDialog,
  type PullRequestMergeMethodKind,
  PullRequestPrimaryAction,
  PullRequestPrivateBadge,
  PullRequestTitleEditor,
  PullRequestUnseenCommitsAlert,
} from '../src/components';

const SAMPLE_TABS = [
  { id: 'summary' as const, label: 'Summary' },
  { id: 'timeline' as const, label: 'Timeline' },
  { id: 'code' as const, label: 'Code' },
];

const SAMPLE_BREAKDOWN = {
  code: { additions: 248, deletions: 62 },
  tests: { additions: 96, deletions: 18 },
  mocks: { additions: 42, deletions: 8 },
  generated: { additions: 28, deletions: 4 },
  docs: { additions: 14, deletions: 4 },
};

const BREAKDOWN_LABELS = {
  code: 'Code',
  tests: 'Tests',
  mocks: 'Mocks',
  generated: 'Generated',
  docs: 'Docs',
  total: 'Total',
};

const PRIMARY_LABELS = {
  readyForReview: 'Ready for review',
  resolveConflicts: 'Resolve conflicts',
  mergeLabel: 'Squash and merge',
  mergingLabel: 'Merging…',
  confirmMerge: 'Confirm merge?',
  enableAutoMerge: 'Enable auto-merge',
  enablingAutoMerge: 'Enabling…',
  confirmAutoMerge: 'Confirm auto-merge?',
  autoMergeArmed: 'Auto-merge enabled',
  autoMergeArmedTooltip: 'Auto-merge enabled: the host will merge this once requirements are met',
  mergedLabel: 'Merged',
  closedLabel: 'Closed',
};

const APPROVE_LABELS = {
  approve: 'Approve',
  approving: 'Approving…',
  confirmApprove: 'Confirm approve?',
  approved: 'Approved',
  finishReview: 'Finish review',
  approvedToastTitle: 'Pull request approved',
  approveFailedTitle: 'Could not submit review',
};

const ACTIONS_LABELS = {
  moreActions: 'More actions',
  refreshing: 'Refreshing pull request…',
  refresh: 'Refresh',
  convertToDraft: 'Convert to draft',
  markReady: 'Ready for review',
  mergeNow: 'Merge now',
  confirmMerge: 'Confirm merge?',
  enableAutoMerge: 'Enable auto-merge',
  confirmAutoMerge: 'Confirm auto-merge?',
  disableAutoMerge: 'Disable auto-merge',
  updateBranch: 'Update branch',
  changeBaseBranch: 'Change base branch…',
  methodSquash: 'Squash and merge',
  methodMerge: 'Create a merge commit',
  methodRebase: 'Rebase and merge',
  deleteBranchAfterMerge: 'Delete branch after merge',
  openOnGithub: 'Open on GitHub',
  copyLink: 'Copy link',
  copyNumber: 'Copy PR number',
  closePr: 'Close PR',
  confirmClose: 'Confirm close?',
  reopenPr: 'Reopen PR',
};

const SAMPLE_CHECKS = [
  {
    id: 'c1',
    name: 'unit-tests / vitest-browser',
    description: 'CI / unit-tests / vitest-browser',
    status: 'failed' as const,
    statusText: 'Failed',
    jobId: 901,
    detailsUrl: 'https://github.com/baton-ai/workspace/actions/runs/901',
  },
  {
    id: 'c2',
    name: 'deploy-preview / approval',
    description: 'Deploy / approval gate',
    status: 'action-required' as const,
    statusText: 'Awaiting action',
    detailsUrl: 'https://github.com/baton-ai/workspace/actions/runs/902',
  },
  {
    id: 'c3',
    name: 'e2e / playwright-macos',
    description: 'CI / e2e / playwright-macos',
    status: 'running' as const,
    statusText: 'Running',
    jobId: 903,
    detailsUrl: 'https://github.com/baton-ai/workspace/actions/runs/903',
  },
  {
    id: 'c4',
    name: 'release-check / cancelled-job',
    description: 'CI / cancelled-job',
    status: 'cancelled' as const,
    statusText: 'Cancelled',
  },
  {
    id: 'c5',
    name: 'lint / biome-and-arch-check',
    description: 'CI / lint',
    status: 'passed' as const,
    statusText: 'Passed',
    jobId: 905,
    detailsUrl: 'https://github.com/baton-ai/workspace/actions/runs/905',
  },
  {
    id: 'c6',
    name: 'typecheck / typescript',
    description: 'CI / typecheck',
    status: 'passed' as const,
    statusText: 'Passed',
    jobId: 906,
    detailsUrl: 'https://github.com/baton-ai/workspace/actions/runs/906',
  },
  {
    id: 'c7',
    name: 'docs / preview-build',
    description: 'Docs / skipped when unchanged',
    status: 'skipped' as const,
    statusText: 'Skipped',
  },
  {
    id: 'c8',
    name: 'coverage / advisory-report',
    description: 'Coverage / neutral',
    status: 'neutral' as const,
    statusText: 'Neutral',
  },
];

const CHECKS_LABELS = {
  heading: 'Some checks were not successful',
  summaryText: '2 of 8 failing',
  emptyText: 'No checks reported',
  rerunFailed: 'Rerun failed',
  rerunAll: 'Rerun all',
  viewLog: 'View log',
  details: 'Details',
  showAll: 'Show all',
  showLess: 'Show less',
};

function DetailHeaderFixture({
  widthClass = 'w-[720px]',
  condensed = false,
  defaultEditingTitle = false,
  showBack = false,
  behindBase = false,
  showUnseenAlert = false,
  initialTab = 'summary',
}: {
  widthClass?: string;
  condensed?: boolean;
  defaultEditingTitle?: boolean;
  showBack?: boolean;
  behindBase?: boolean;
  showUnseenAlert?: boolean;
  initialTab?: PullRequestDetailTabId;
}) {
  const [tab, setTab] = useState<PullRequestDetailTabId>(initialTab);
  const [order, setOrder] = useState<'newest' | 'oldest'>('newest');
  const [method, setMethod] = useState<PullRequestMergeMethodKind>('squash');
  const [deleteBranch, setDeleteBranch] = useState(false);

  return (
    <div
      className={`${widthClass} max-w-full overflow-hidden rounded-lg border border-border bg-background`}
    >
      <PullRequestDetailHeaderFrame
        condensed={condensed}
        crumbs={
          <PullRequestDetailCrumbs
            repository="baton-ai/workspace"
            number={42}
            title="Align PR detail header, actions, and grouped checks popover"
            status="open"
            condensed={condensed}
            repositoryUrl="https://github.com/baton-ai/workspace"
            pullRequestUrl="https://github.com/baton-ai/workspace/pull/42"
            onBack={showBack ? () => {} : undefined}
            onOpenUrl={() => {}}
          />
        }
        actions={
          <>
            <PullRequestPrivateBadge label="Private" />
            <PullRequestApproveAction
              pullRequestKey="demo:42"
              state="approve"
              labels={APPROVE_LABELS}
              onApprove={() => true}
            />
            <PullRequestPrimaryAction
              pullRequestKey="demo:42"
              primaryAction="merge"
              labels={PRIMARY_LABELS}
              onMerge={() => {}}
            />
            <PullRequestActionsMenu
              pullRequestKey="demo:42"
              status="open"
              isDraft={false}
              autoMergeEnabled={false}
              allowAutoMerge
              showUpdateBranch={behindBase}
              selectedMergeMethod={method}
              deleteBranchAfterMerge={deleteBranch}
              copyLinkShortcut="⇧⌘C"
              copyNumberShortcut="⇧⌘N"
              labels={ACTIONS_LABELS}
              onRefresh={() => {}}
              onSetDraft={() => {}}
              onMarkReady={() => {}}
              onToggleAutoMerge={() => {}}
              onUpdateBranch={() => {}}
              onChangeBaseBranch={() => {}}
              onSelectMergeMethod={setMethod}
              onDeleteBranchChange={setDeleteBranch}
              onOpenExternal={() => {}}
              onCopyLink={() => {}}
              onCopyNumber={() => {}}
              onClose={() => {}}
              onReopen={() => {}}
            />
          </>
        }
        condensedRow={
          <PullRequestDetailCondensedRow
            authorAvatar={
              <PullRequestActorLabel
                actor={{ login: 'octocat', htmlUrl: 'https://github.com/octocat' }}
                variant="avatar"
                className="shrink-0"
              />
            }
            updated="12m ago"
            base={
              <PullRequestBaseBranch
                baseBranch="main"
                freshness={behindBase ? { behindBy: 3, canUpdate: true } : null}
                hidden={!condensed}
                iconClassName="size-3"
                onUpdateBranch={() => {}}
              />
            }
            headBranch="feat/pr-detail-header-alignment"
            changedFiles={14}
            diffStat={
              <PullRequestChangeBreakdownStat
                additions={428}
                deletions={96}
                breakdown={SAMPLE_BREAKDOWN}
                labels={BREAKDOWN_LABELS}
                className="shrink-0 font-mono text-2xs"
              />
            }
          />
        }
        body={
          <PullRequestDetailHeaderBody
            title={
              <PullRequestTitleEditor
                pullRequestKey="demo:42"
                title="Align PR detail header, actions, and grouped checks popover"
                editable
                defaultEditing={defaultEditingTitle}
                editLabel="Edit title"
                saveLabel="Save"
                cancelLabel="Cancel"
                onSave={() => true}
              />
            }
            author={
              <PullRequestActorLabel
                actor={{ login: 'octocat', htmlUrl: 'https://github.com/octocat' }}
                onOpenProfile={() => {}}
              />
            }
            updated="updated 12m ago"
            checkout={
              <PullRequestCopyableCode
                value="gh pr checkout 42"
                copyLabel="Copy checkout command"
                copiedLabel="Checkout command copied"
                copiedShortLabel="Copied"
                className="ml-auto font-mono"
                tooltipSide="bottom"
              />
            }
            base={
              <PullRequestBaseBranch
                baseBranch="main"
                freshness={behindBase ? { behindBy: 3, canUpdate: true } : null}
                hidden={condensed}
                onUpdateBranch={() => {}}
              />
            }
            head={
              <PullRequestCopyableCode
                value="feat/pr-detail-header-alignment"
                copyLabel="Copy branch name"
                copiedLabel="Branch name copied"
                copiedShortLabel="Copied"
              />
            }
            files="14 files"
            diffStat={
              <PullRequestChangeBreakdownStat
                additions={428}
                deletions={96}
                breakdown={SAMPLE_BREAKDOWN}
                labels={BREAKDOWN_LABELS}
                className="shrink-0 font-mono text-xs"
              />
            }
          />
        }
        unseenAlert={
          showUnseenAlert ? (
            <PullRequestUnseenCommitsAlert
              description="New commits were pushed. A merge or review still applies to 8f2a41c."
              actionLabel="Load new commits"
              onLoadNewCommits={() => {}}
            />
          ) : null
        }
        tabBar={
          <PullRequestDetailTabBar tabs={SAMPLE_TABS} value={tab} onValueChange={setTab}>
            {tab === 'summary' ? (
              <PullRequestChecksPopover
                status="failed"
                hasFailed
                checks={SAMPLE_CHECKS}
                labels={CHECKS_LABELS}
                onRerunFailed={() => {}}
                onRerunAll={() => {}}
                onViewLog={() => {}}
                onOpenDetails={() => {}}
              />
            ) : tab === 'timeline' ? (
              <PullRequestDetailTimelineControls
                commentCount={18}
                commitCount={6}
                approvalCount={2}
                order={order}
                newestLabel="Newest first"
                oldestLabel="Oldest first"
                toggleAriaLabel="Toggle timeline order"
                onToggleOrder={() => setOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
              />
            ) : null}
          </PullRequestDetailTabBar>
        }
      />
    </div>
  );
}

const meta = {
  title: 'Pull Request/Detail Controls',
  component: PullRequestPrimaryAction,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof PullRequestPrimaryAction>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HeaderWide: Story = {
  args: { pullRequestKey: 'demo:42', primaryAction: 'merge', labels: PRIMARY_LABELS },
  render: () => <DetailHeaderFixture widthClass="w-[720px]" />,
};

export const HeaderNarrow = {
  render: () => <DetailHeaderFixture widthClass="w-[420px]" showBack />,
};

export const HeaderCondensed = {
  render: () => <DetailHeaderFixture widthClass="w-[720px]" condensed />,
};

export const TitleEditing = {
  render: () => <DetailHeaderFixture widthClass="w-[720px]" defaultEditingTitle />,
};

export const CopyableCode = {
  render: () => (
    <div className="flex w-[520px] flex-col gap-3 rounded-lg border border-border bg-background p-4 pt-12 text-xs text-muted-foreground">
      <div className="flex items-center justify-between gap-2">
        <span>Checkout command:</span>
        <PullRequestCopyableCode
          value="gh pr checkout 42"
          copyLabel="Copy checkout command"
          copiedLabel="Checkout command copied"
          copiedShortLabel="Copied"
          defaultOpen
          className="font-mono"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>Head branch:</span>
        <PullRequestCopyableCode
          value="feat/pr-detail-header-alignment"
          copyLabel="Copy branch name"
          copiedLabel="Branch name copied"
          copiedShortLabel="Copied"
          className="font-mono"
        />
      </div>
    </div>
  ),
};

export const CopyableCodeCopied = {
  render: () => (
    <div className="flex w-[520px] flex-col gap-3 rounded-lg border border-border bg-background p-4 pt-12 text-xs text-muted-foreground">
      <div className="flex items-center justify-between gap-2">
        <span>Checkout command:</span>
        <PullRequestCopyableCode
          value="gh pr checkout 42"
          copyLabel="Copy checkout command"
          copiedLabel="Checkout command copied"
          copiedShortLabel="Copied"
          defaultOpen
          defaultCopied
          className="font-mono"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>Head branch:</span>
        <PullRequestCopyableCode
          value="feat/pr-detail-header-alignment"
          copyLabel="Copy branch name"
          copiedLabel="Branch name copied"
          copiedShortLabel="Copied"
          className="font-mono"
        />
      </div>
    </div>
  ),
};

export const BaseBranchBehind = {
  render: () => <DetailHeaderFixture widthClass="w-[720px]" behindBase />,
};

export const ChangeBreakdownTooltip = {
  render: () => (
    <div className="flex w-[420px] items-start justify-center rounded-lg border border-border bg-background px-12 pt-6 pb-44">
      <PullRequestChangeBreakdownStat
        additions={428}
        deletions={96}
        breakdown={SAMPLE_BREAKDOWN}
        labels={BREAKDOWN_LABELS}
        defaultOpen
        className="font-mono text-xs"
      />
    </div>
  ),
};

export const PrimaryActionMatrix = {
  render: () => (
    <div className="@container/pr-header flex w-[720px] flex-wrap items-center gap-3 rounded-lg border border-border bg-background p-4">
      <PullRequestPrimaryAction
        pullRequestKey="s8:merge"
        primaryAction="merge"
        labels={PRIMARY_LABELS}
        onMerge={() => {}}
      />
      <PullRequestPrimaryAction
        pullRequestKey="s8:blocked"
        primaryAction="merge"
        mergeBlockedReason="Required status checks must pass before merging"
        labels={PRIMARY_LABELS}
        onMerge={() => {}}
      />
      <PullRequestPrimaryAction
        pullRequestKey="s8:auto"
        primaryAction="enable-auto-merge"
        labels={PRIMARY_LABELS}
        onEnableAutoMerge={() => {}}
      />
      <PullRequestPrimaryAction
        pullRequestKey="s8:armed"
        primaryAction="auto-merge-armed"
        labels={PRIMARY_LABELS}
      />
      <PullRequestPrimaryAction
        pullRequestKey="s8:ready"
        primaryAction="ready"
        labels={PRIMARY_LABELS}
        onReady={() => {}}
      />
      <PullRequestPrimaryAction
        pullRequestKey="s8:resolve"
        primaryAction="resolve"
        labels={PRIMARY_LABELS}
        onResolveConflicts={() => {}}
      />
      <PullRequestPrimaryAction
        pullRequestKey="s8:merged"
        primaryAction="merged"
        labels={PRIMARY_LABELS}
      />
      <PullRequestPrimaryAction
        pullRequestKey="s8:closed"
        primaryAction="closed"
        labels={PRIMARY_LABELS}
      />
    </div>
  ),
};

export const ApproveActionStates = {
  render: () => (
    <div className="@container/pr-header flex w-[600px] flex-wrap items-center gap-3 rounded-lg border border-border bg-background p-4">
      <PullRequestApproveAction
        pullRequestKey="s9:outline"
        state="approve"
        emphasized={false}
        labels={APPROVE_LABELS}
        onApprove={() => true}
      />
      <PullRequestApproveAction
        pullRequestKey="s9:emphasized"
        state="approve"
        emphasized
        labels={APPROVE_LABELS}
        onApprove={() => true}
      />
      <PullRequestApproveAction
        pullRequestKey="s9:approved"
        state="approved"
        labels={APPROVE_LABELS}
        onApprove={() => true}
      />
      <PullRequestApproveAction
        pullRequestKey="s9:draft"
        state="approve"
        hasPendingDraft
        emphasized
        labels={APPROVE_LABELS}
        onApprove={() => true}
        onFinishReview={() => {}}
      />
    </div>
  ),
};

export const OverflowMenu = {
  render: () => {
    const [method, setMethod] = useState<PullRequestMergeMethodKind>('squash');
    const [del, setDel] = useState(true);
    return (
      <div className="flex w-[420px] justify-end rounded-lg border border-border bg-background p-6 pb-[460px]">
        <PullRequestActionsMenu
          pullRequestKey="s10:menu"
          status="open"
          isDraft={false}
          autoMergeEnabled={false}
          allowAutoMerge
          showMergeNow
          showUpdateBranch
          selectedMergeMethod={method}
          deleteBranchAfterMerge={del}
          copyLinkShortcut="⇧⌘C"
          copyNumberShortcut="⇧⌘N"
          labels={ACTIONS_LABELS}
          onRefresh={() => {}}
          onSetDraft={() => {}}
          onMarkReady={() => {}}
          onMergeNow={() => {}}
          onToggleAutoMerge={() => {}}
          onUpdateBranch={() => {}}
          onChangeBaseBranch={() => {}}
          onSelectMergeMethod={setMethod}
          onDeleteBranchChange={setDel}
          onOpenExternal={() => {}}
          onCopyLink={() => {}}
          onCopyNumber={() => {}}
          onClose={() => {}}
          onReopen={() => {}}
        />
      </div>
    );
  },
};

export const TabBarContexts = {
  render: () => (
    <div className="flex w-[720px] flex-col gap-4">
      <div className="overflow-hidden rounded-lg border border-border bg-background">
        <PullRequestDetailTabBar
          tabs={SAMPLE_TABS}
          value="summary"
          ariaLabel="Summary pull request tabs"
        >
          <PullRequestChecksPopover
            status="passed"
            hasFailed={false}
            checks={SAMPLE_CHECKS.filter((c) => c.status === 'passed')}
            labels={{
              ...CHECKS_LABELS,
              heading: 'All checks have passed',
              summaryText: 'All checks passed',
            }}
          />
        </PullRequestDetailTabBar>
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-background">
        <PullRequestDetailTabBar
          tabs={SAMPLE_TABS}
          value="timeline"
          ariaLabel="Timeline pull request tabs"
        >
          <PullRequestDetailTimelineControls
            commentCount={18}
            commitCount={6}
            approvalCount={2}
            order="newest"
            newestLabel="Newest first"
            oldestLabel="Oldest first"
            toggleAriaLabel="Show oldest activity first"
            onToggleOrder={() => {}}
          />
        </PullRequestDetailTabBar>
      </div>
    </div>
  ),
};

export const ChecksPopoverCollapsed = {
  render: () => (
    <div className="flex w-[600px] justify-end rounded-lg border border-border bg-background p-4 pb-80">
      <PullRequestChecksPopover
        status="failed"
        hasFailed
        defaultOpen
        checks={SAMPLE_CHECKS}
        labels={CHECKS_LABELS}
        onRerunFailed={() => {}}
        onRerunAll={() => {}}
        onViewLog={() => {}}
        onOpenDetails={() => {}}
      />
    </div>
  ),
};

export const ChecksPopoverExpanded = {
  render: () => (
    <div className="flex w-[600px] justify-end rounded-lg border border-border bg-background p-4 pb-96">
      <PullRequestChecksPopover
        status="failed"
        hasFailed
        defaultOpen
        defaultShowAll
        checks={SAMPLE_CHECKS}
        labels={CHECKS_LABELS}
        onRerunFailed={() => {}}
        onRerunAll={() => {}}
        onViewLog={() => {}}
        onOpenDetails={() => {}}
      />
    </div>
  ),
};

export const JobLogDialogOpen = {
  render: () => (
    <PullRequestJobLogDialog
      open
      jobName="unit-tests / vitest-browser"
      content={`$ pnpm --filter @batonai/ui test\n✓ src/components/pull-request/pull-request-detail-controls.test.tsx (5)\n✕ src/components/pull-request/pull-request-checks-popover.test.tsx\n  AssertionError: expected 2 failing checks to be rendered above completed group`}
      truncated
      loadingLabel="Loading job log…"
      truncatedLabel="Log truncated to the trailing bytes."
      copyLabel="Copy log"
      closeLabel="Close"
      onOpenChange={() => {}}
      onCopy={() => {}}
    />
  ),
};

export const UnseenHeadShaAlert = {
  render: () => <DetailHeaderFixture widthClass="w-[720px]" showUnseenAlert />,
};

export const DetailSkeletonSeed = {
  render: () => (
    <div className="h-[520px] w-[720px] overflow-hidden rounded-lg border border-border bg-background">
      <PullRequestDetailSkeleton
        seed={{
          repository: 'baton-ai/workspace',
          number: 42,
          title: 'Align PR detail header, actions, and grouped checks popover',
          status: 'open',
          author: { login: 'octocat' },
          updatedAt: new Date(Date.now() - 12 * 60_000).toISOString(),
          baseBranch: 'main',
          headBranch: 'feat/pr-detail-header-alignment',
          additions: 428,
          deletions: 96,
          changedFiles: 14,
          checksStatus: 'failed',
          labels: [
            { name: 'ui-parity', color: '0e8a16' },
            { name: 'pull-request', color: '1d76db' },
          ],
        }}
      />
    </div>
  ),
};

export const DetailSkeletonCold = {
  render: () => (
    <div className="h-[520px] w-[720px] overflow-hidden rounded-lg border border-border bg-background">
      <PullRequestDetailSkeleton number={42} label="Loading pull request…" />
    </div>
  ),
};
