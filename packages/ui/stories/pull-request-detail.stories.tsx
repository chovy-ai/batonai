import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  PullRequestBaseBranch,
  PullRequestChangeBreakdownStat,
  PullRequestChecksPopover,
  PullRequestDetailSkeleton,
  PullRequestDetailTabs,
  PullRequestMergeButton,
  PullRequestTitleEditor,
} from '../src/components';

const meta = {
  title: 'Pull Request/Detail Controls',
  component: PullRequestMergeButton,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof PullRequestMergeButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MergeSplitButton: Story = {
  args: {
    prKey: 'demo:42',
    canMerge: true,
    defaultMethod: 'squash',
    labels: {
      merge: 'Merge PR',
      confirm: 'Confirm',
      methodMerge: 'Create a merge commit',
      methodSquash: 'Squash and merge',
      methodRebase: 'Rebase and merge',
      deleteBranchAfterMerge: 'Delete branch after merge',
      optionsAriaLabel: 'Merge options',
    },
    onMerge: () => true,
  },
};

export const HeaderControls = {
  render: () => (
    <div className="flex max-w-2xl flex-col gap-3">
      <PullRequestTitleEditor
        title="Port GitHub Pull Request review workspace"
        editLabel="Edit title"
        saveLabel="Save"
        cancelLabel="Cancel"
        onSave={() => true}
      />
      <div className="flex flex-wrap items-center gap-3">
        <PullRequestBaseBranch
          headBranch="feat/pr-review"
          baseBranch="main"
          copyLabel="Copy"
          copiedLabel="Copied"
          editLabel="Change base branch"
          saveLabel="Save"
          cancelLabel="Cancel"
          onSaveBaseBranch={() => true}
        />
        <PullRequestChangeBreakdownStat
          additions={240}
          deletions={48}
          breakdown={{
            code: { additions: 180, deletions: 40 },
            tests: { additions: 60, deletions: 8 },
            mocks: { additions: 0, deletions: 0 },
            docs: { additions: 0, deletions: 0 },
            generated: { additions: 0, deletions: 0 },
          }}
          labels={{ code: 'Code', tests: 'Tests', docs: 'Docs', generated: 'Generated' }}
        />
        <PullRequestChecksPopover
          status="failed"
          hasFailed
          checks={[
            { id: '1', name: 'lint', status: 'passed', statusText: 'Passed', jobId: 101 },
            { id: '2', name: 'unit-tests', status: 'failed', statusText: 'Failed', jobId: 102 },
          ]}
          labels={{
            heading: 'Checks',
            summaryText: '1 check failed',
            emptyText: 'No checks',
            rerunFailed: 'Rerun failed',
            rerunAll: 'Rerun all',
            viewLog: 'View log',
            details: 'Details',
          }}
          onRerunFailed={() => {}}
          onRerunAll={() => {}}
          onViewLog={() => {}}
        />
      </div>
      <PullRequestDetailTabs
        tabs={[
          { id: 'summary', label: 'Summary', count: 4 },
          { id: 'timeline', label: 'Timeline', count: 7 },
          { id: 'code', label: 'Code', count: 12 },
        ]}
        activeTab="summary"
        onChange={() => {}}
      />
    </div>
  ),
};

export const DetailSkeleton = {
  render: () => <PullRequestDetailSkeleton label="Loading detail" />,
};
