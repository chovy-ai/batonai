import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestListRow, type PullRequestListRowItem } from './pull-request-list-row';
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
  hasConflicts: false,
  author: { login: 'alice' },
  headBranch: 'feat/pr-review',
  additions: 120,
  deletions: 15,
  checksStatus: 'passed',
  reviewStatus: 'approved',
  labels: [{ name: 'ui', color: '0052cc' }],
  updatedAt: '2026-12-12T10:00:00.000Z',
};

describe('PullRequestListRow', () => {
  it('renders number, title, diff stat, labels, and calls onSelect on click', async () => {
    const onSelect = vi.fn();
    const { container } = await renderUi(
      <PullRequestListRow
        item={sampleItem}
        selected={false}
        showRepo
        labels={{
          statusLabel: 'Open',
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
});

describe('PullRequestUnavailable', () => {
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
