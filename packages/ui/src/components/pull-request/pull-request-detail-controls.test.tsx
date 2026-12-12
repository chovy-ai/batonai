import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestCheckRunRow } from './pull-request-check-run-row';
import { PullRequestDetailTabs } from './pull-request-detail-tabs';
import { PullRequestMergeButton } from './pull-request-merge-button';
import { PullRequestTitleEditor } from './pull-request-title-editor';

describe('PullRequestMergeButton', () => {
  it('requires inline confirm and defaults deleteBranch to false', async () => {
    const onMerge = vi.fn();
    const { container } = await renderUi(
      <PullRequestMergeButton
        prKey="pr-1"
        canMerge
        defaultMethod="squash"
        labels={{
          merge: 'Merge PR',
          confirm: 'Confirm',
          methodMerge: 'Merge commit',
          methodSquash: 'Squash',
          methodRebase: 'Rebase',
          deleteBranchAfterMerge: 'Delete branch after merge',
          optionsAriaLabel: 'Merge options',
        }}
        onMerge={onMerge}
      />,
    );
    const primaryButton = container.querySelector('button');
    expect(primaryButton?.textContent).toContain('Merge PR');
    await act(async () => {
      primaryButton?.click();
    });
    expect(onMerge).not.toHaveBeenCalled();
    expect(primaryButton?.textContent).toContain('Confirm');
    await act(async () => {
      primaryButton?.click();
    });
    expect(onMerge).toHaveBeenCalledWith('squash', false);
  });
});

describe('PullRequestTitleEditor', () => {
  it('opens inline input on edit click', async () => {
    const onSave = vi.fn();
    const { container } = await renderUi(
      <PullRequestTitleEditor
        title="Original title"
        editLabel="Edit title"
        saveLabel="Save"
        cancelLabel="Cancel"
        onSave={onSave}
      />,
    );
    expect(container.textContent).toContain('Original title');
    const editBtn = container.querySelector('button[aria-label="Edit title"]') as HTMLButtonElement;
    await act(async () => {
      editBtn.click();
    });
    expect(container.querySelector('input')?.value).toBe('Original title');
  });
});

describe('PullRequestCheckRunRow & PullRequestDetailTabs', () => {
  it('invokes onViewLog and switches tabs', async () => {
    const onViewLog = vi.fn();
    const onTabChange = vi.fn();
    const { container } = await renderUi(
      <div>
        <PullRequestCheckRunRow
          check={{
            id: 'c1',
            name: 'ci / test',
            status: 'failed',
            statusText: 'Failed',
            jobId: 99,
          }}
          viewLogLabel="View log"
          detailsLabel="Details"
          onViewLog={onViewLog}
        />
        <PullRequestDetailTabs
          tabs={[
            { id: 'summary', label: 'Summary', count: 3 },
            { id: 'timeline', label: 'Timeline', count: 2 },
            { id: 'code', label: 'Code', count: 5 },
          ]}
          activeTab="summary"
          onChange={onTabChange}
        />
      </div>,
    );
    const buttons = [...container.querySelectorAll('button')];
    const logBtn = buttons.find((b) => b.textContent?.includes('View log'));
    logBtn?.click();
    expect(onViewLog).toHaveBeenCalledWith(99, 'ci / test');

    const codeTab = buttons.find((b) => b.getAttribute('data-tab') === 'code');
    codeTab?.click();
    expect(onTabChange).toHaveBeenCalledWith('code');
  });
});
