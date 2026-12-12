import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  PullRequestListEmpty,
  PullRequestListRow,
  type PullRequestListRowItem,
  PullRequestListSkeleton,
  PullRequestUnavailable,
} from '../src/components';

const sampleRow: PullRequestListRowItem = {
  id: 'github.com:chovy-ai/batonai:42',
  host: 'github.com',
  owner: 'chovy-ai',
  repo: 'batonai',
  number: 42,
  title: 'Add GitHub Pull Request review workspace',
  htmlUrl: 'https://github.com/chovy-ai/batonai/pull/128',
  status: 'open',
  isDraft: false,
  hasConflicts: false,
  author: { login: 'octocat' },
  headBranch: 'feat/pr-review',
  additions: 342,
  deletions: 48,
  checksStatus: 'passed',
  reviewStatus: 'approved',
  labels: [
    { name: 'feature', color: '0052cc' },
    { name: 'ui', color: '0e8a16' },
  ],
  updatedAt: '2026-12-12T10:00:00.000Z',
};

const meta = {
  title: 'Pull Request/List Components',
  component: PullRequestListRow,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof PullRequestListRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RowSelected: Story = {
  args: {
    item: sampleRow,
    selected: true,
    showRepo: true,
    labels: {
      statusLabel: 'Open',
      checksLabel: 'Passed',
      reviewLabel: 'Approved',
      copyLink: 'Copy link',
      openExternal: 'Open on GitHub',
    },
    onSelect: () => {},
    onCopyLink: () => {},
    onOpenExternal: () => {},
  },
};

export const UnavailableState = {
  render: () => (
    <PullRequestUnavailable
      title="Not signed in to GitHub CLI"
      description="Run gh auth login in your terminal to sign in, then re-check."
      commandHint="gh auth login"
      retryLabel="Re-check"
      onRetry={() => {}}
    />
  ),
};

export const EmptyList = {
  render: () => (
    <PullRequestListEmpty
      title="No matching pull requests"
      description="Try adjusting your filters or clearing the search query."
      clearLabel="Clear filters"
      showClearAction
      onClearFilters={() => {}}
    />
  ),
};

export const LoadingSkeleton = {
  render: () => <PullRequestListSkeleton label="Loading pull requests" />,
};
