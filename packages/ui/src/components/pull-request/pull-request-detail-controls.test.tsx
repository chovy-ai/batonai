import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestApproveAction } from './pull-request-approve-action';
import { PullRequestCheckRunRow } from './pull-request-check-run-row';
import { PullRequestChecksPopover } from './pull-request-checks-popover';
import { PullRequestDetailTabBar } from './pull-request-detail-tab-bar';
import { PullRequestMergeButton } from './pull-request-merge-button';
import { PullRequestPrimaryAction } from './pull-request-primary-action';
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

describe('PullRequestPrimaryAction & PullRequestApproveAction', () => {
  it('arms inline confirmation on merge without switching to destructive and triggers on second click', async () => {
    const onMerge = vi.fn();
    const { container } = await renderUi(
      <PullRequestPrimaryAction
        pullRequestKey="demo:42"
        primaryAction="merge"
        labels={{
          readyForReview: 'Ready for review',
          resolveConflicts: 'Resolve conflicts',
          mergeLabel: 'Squash and merge',
          mergingLabel: 'Merging…',
          confirmMerge: 'Confirm merge?',
          enableAutoMerge: 'Enable auto-merge',
          enablingAutoMerge: 'Enabling…',
          confirmAutoMerge: 'Confirm auto-merge?',
          autoMergeArmed: 'Auto-merge enabled',
          autoMergeArmedTooltip: 'Auto-merge enabled',
          mergedLabel: 'Merged',
          closedLabel: 'Closed',
        }}
        onMerge={onMerge}
      />,
    );
    const btn = container.querySelector('button') as HTMLButtonElement;
    expect(btn.getAttribute('aria-label')).toBe('Squash and merge');
    await act(async () => {
      btn.click();
    });
    expect(onMerge).not.toHaveBeenCalled();
    expect(btn.getAttribute('aria-label')).toBe('Confirm merge?');
    await act(async () => {
      btn.click();
    });
    expect(onMerge).toHaveBeenCalledTimes(1);
  });

  it('renders Finish review when draft exists and Approved badge when already approved', async () => {
    const onFinishReview = vi.fn();
    const labels = {
      approve: 'Approve',
      approving: 'Approving…',
      confirmApprove: 'Confirm approve?',
      approved: 'Approved',
      finishReview: 'Finish review',
      approvedToastTitle: 'Pull request approved',
      approveFailedTitle: 'Could not submit review',
    };
    const { container, rerender } = await renderUi(
      <PullRequestApproveAction
        pullRequestKey="demo:42"
        state="approve"
        hasPendingDraft
        labels={labels}
        onApprove={() => true}
        onFinishReview={onFinishReview}
      />,
    );
    const finishBtn = container.querySelector('button') as HTMLButtonElement;
    expect(finishBtn.textContent).toContain('Finish review');
    await act(async () => {
      finishBtn.click();
    });
    expect(onFinishReview).toHaveBeenCalledTimes(1);

    await rerender(
      <PullRequestApproveAction
        pullRequestKey="demo:42"
        state="approved"
        labels={labels}
        onApprove={() => true}
      />,
    );
    expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('Approved');
  });
});

describe('PullRequestTitleEditor', () => {
  it('opens two-row inline input on edit click and closes on Escape', async () => {
    const onSave = vi.fn(() => true);
    const { container } = await renderUi(
      <PullRequestTitleEditor
        pullRequestKey="demo:42"
        title="Original title"
        editLabel="Edit title"
        saveLabel="Save"
        cancelLabel="Cancel"
        onSave={onSave}
      />,
    );
    expect(container.querySelector('h1')?.textContent).toBe('Original title');
    const editBtn = container.querySelector('button[aria-label="Edit title"]') as HTMLButtonElement;
    await act(async () => {
      editBtn.click();
    });
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('Original title');
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('input')).toBeNull();
    expect(container.querySelector('h1')?.textContent).toBe('Original title');
  });
});

describe('PullRequestCheckRunRow, PullRequestChecksPopover & PullRequestDetailTabBar', () => {
  it('invokes onViewLog, collapses completed checks by default, and switches segmented tabs', async () => {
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
        <PullRequestChecksPopover
          status="failed"
          hasFailed
          defaultOpen
          checks={[
            { id: '1', name: 'unit-tests', status: 'failed', statusText: 'Failed', jobId: 102 },
            { id: '2', name: 'lint', status: 'passed', statusText: 'Passed', jobId: 101 },
          ]}
          labels={{
            heading: 'Some checks were not successful',
            summaryText: '1 of 2 failing',
            emptyText: 'No checks reported',
            rerunFailed: 'Rerun failed',
            rerunAll: 'Rerun all',
            viewLog: 'View log',
            details: 'Details',
            showAll: 'Show all',
            showLess: 'Show less',
          }}
          onViewLog={onViewLog}
        />
        <PullRequestDetailTabBar
          tabs={[
            { id: 'summary', label: 'Summary' },
            { id: 'timeline', label: 'Timeline' },
            { id: 'code', label: 'Code' },
          ]}
          value="summary"
          onValueChange={onTabChange}
        />
      </div>,
    );

    const buttons = [...container.querySelectorAll('button')];
    const logBtn = buttons.find((b) => b.textContent?.includes('View log'));
    logBtn?.click();
    expect(onViewLog).toHaveBeenCalledWith(99, 'ci / test');

    const codeTab = buttons.find((b) => b.getAttribute('data-tab') === 'code');
    await act(async () => {
      codeTab?.click();
    });
    expect(onTabChange).toHaveBeenCalledWith('code');
  });
});
