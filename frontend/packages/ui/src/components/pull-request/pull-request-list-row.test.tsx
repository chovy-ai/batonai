import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestListEmpty, truncateQueryGraphemes } from './pull-request-list-empty';
import { PullRequestListRow, type PullRequestListRowItem } from './pull-request-list-row';
import { PullRequestListSkeleton } from './pull-request-list-skeleton';
import { PullRequestListView } from './pull-request-list-view';
import { PullRequestUnavailable } from './pull-request-unavailable';

const sampleItem: PullRequestListRowItem = {
  id: 'github.com:chovy-ai/batonai#42',
  host: 'github.com',
  owner: 'chovy-ai',
  repo: 'batonai',
  number: 42,
  title: 'Port PR review pages',
  htmlUrl: 'https://github.com/chovy-ai/batonai/pull/42',
  status: 'open',
  isDraft: false,
  hasConflicts: true,
  author: { login: 'alice' },
  headBranch: 'feat/pr-review',
  additions: 120,
  deletions: 15,
  checksStatus: 'passed',
  reviewStatus: 'approved',
  labels: [
    { name: 'ui', color: '0052cc' },
    { name: 'feature', color: '0e8a16' },
    { name: 'high-priority', color: 'd73a4a' },
    { name: 'extra', color: '5319e7' },
  ],
  updatedAt: '2026-12-12T10:00:00.000Z',
};

describe('PullRequestListRow', () => {
  it('renders number, title, diff stat, labels with overflow, and calls onSelect on click', async () => {
    const onSelect = vi.fn();
    const { container } = await renderUi(
      <PullRequestListRow
        item={sampleItem}
        selected={false}
        showRepo
        labels={{
          statusLabel: 'Open',
          conflictLabel: 'Has merge conflicts',
          checksLabel: 'Passed',
          reviewLabel: 'Approved',
          copyLink: 'Copy link',
          openExternal: 'Open on GitHub',
        }}
        onSelect={onSelect}
      />,
    );
    expect(container.textContent).toContain('#42');
    expect(container.textContent).toContain('Port PR review pages');
    expect(container.textContent).toContain('+120');
    expect(container.textContent).toContain('-15');
    expect(container.textContent).toContain('ui');
    expect(container.textContent).toContain('+1');
    const button = container.querySelector('button');
    button?.click();
    expect(onSelect).toHaveBeenCalledWith(sampleItem);
  });

  it('omits diff stat when additions and deletions are zero', async () => {
    const { container } = await renderUi(
      <PullRequestListRow
        item={{ ...sampleItem, additions: 0, deletions: 0 }}
        selected
        labels={{
          statusLabel: 'Open',
          copyLink: 'Copy link',
          openExternal: 'Open on GitHub',
        }}
        onSelect={vi.fn()}
      />,
    );
    expect(container.textContent).not.toContain('+0');
  });

  it('reveals speed actions when Shift speed mode is forced', async () => {
    const onSpeedAction = vi.fn();
    const { container } = await renderUi(
      <PullRequestListView
        groups={[{ id: 'authored', label: 'Authored', items: [sampleItem] }]}
        forceSpeedActions
        getRowLabels={() => ({
          statusLabel: 'Open',
          copyLink: 'Copy link',
          openExternal: 'Open on GitHub',
          speedActions: {
            groupLabel: 'Quick actions',
            close: 'Close',
            closeTooltip: 'Close immediately',
            merge: 'Merge',
            mergeTooltip: 'Merge immediately',
            ready: 'Ready for review',
            readyTooltip: 'Ready immediately',
            reopen: 'Reopen',
            reopenTooltip: 'Reopen immediately',
          },
        })}
        onSelect={vi.fn()}
        onSpeedAction={onSpeedAction}
      />,
    );
    expect(container.textContent).toContain('Authored');
    const closeBtn = container.querySelector(
      'button[aria-label="Close #42"]',
    ) as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();
    closeBtn?.click();
    expect(onSpeedAction).toHaveBeenCalledWith(sampleItem, 'close');
  });
});

describe('PullRequestListSkeleton & PullRequestListEmpty & PullRequestUnavailable', () => {
  it('renders 7 staggered skeleton rows with non-pulsing caption', async () => {
    const { container } = await renderUi(
      <PullRequestListSkeleton rows={7} caption="Loading pull requests…" />,
    );
    expect(container.textContent).toContain('Loading pull requests…');
    expect(container.querySelectorAll('.grid').length).toBe(7);
  });

  it('renders BranchMark SVG empty states and truncates long grapheme queries', async () => {
    const onAddProject = vi.fn();
    const { container } = await renderUi(
      <PullRequestListEmpty
        variant="no_projects"
        title="No projects in this workspace"
        description="Add a project to get started."
        addProjectLabel="Add project"
        onAddProject={onAddProject}
      />,
    );
    expect(container.querySelector('svg')).not.toBeNull();
    container.querySelector('button')?.click();
    expect(onAddProject).toHaveBeenCalledTimes(1);
    expect(truncateQueryGraphemes('a'.repeat(60), 10)).toBe(`${'a'.repeat(10)}…`);
  });

  it('renders command hint and triggers onRetry', async () => {
    const onRetry = vi.fn();
    const { container } = await renderUi(
      <PullRequestUnavailable
        title="Not signed in"
        description="Run gh auth login"
        commandHint="gh auth login"
        retryLabel="Re-check"
        onRetry={onRetry}
      />,
    );
    expect(container.textContent).toContain('gh auth login');
    container.querySelector('button')?.click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
