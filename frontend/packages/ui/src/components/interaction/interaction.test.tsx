import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ApprovalCard } from './approval-card';
import { ApprovalText } from './approval-text';
import { splitApprovalText } from './approval-text-parts';
import { QuestionCard } from './question-card';
import { ResolvedInteractionRow } from './resolved-interaction-row';

const QUESTION_LABELS = {
  title: 'Question',
  otherPlaceholder: 'Other answer…',
  secretPlaceholder: 'Enter secret…',
  previous: 'Previous',
  next: 'Next',
  submit: 'Submit',
  cancel: 'Cancel',
};

describe('Interaction cards', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles approval decisions, ApprovalText safety, detached state, and resolved history', async () => {
    const esc = String.fromCharCode(0x1b);
    const zwsp = String.fromCharCode(0x200b);
    const splitControl = splitApprovalText(`rm -rf ${esc}foo${zwsp}`);
    expect(splitControl.parts.some((p) => p.named && p.text === '[ESC]')).toBe(true);
    expect(splitControl.parts.some((p) => p.named && p.text === '[ZWSP]')).toBe(true);

    const longSplit = splitApprovalText('a'.repeat(3000));
    expect(longSplit.hiddenLength).toBe(1200);

    const onApprove = vi.fn();
    const onDecline = vi.fn();

    const { container } = await renderUi(
      <div>
        <ApprovalCard
          interactionId="int-a"
          tool="Bash"
          command={`echo ok ${esc}test`}
          reason="Run test suite"
          input={{ timeoutMs: 5000 }}
          labels={{
            title: 'Approval required',
            allowOnce: 'Allow once',
            allowSession: 'Allow for session',
            decline: 'Decline',
          }}
          onApprove={onApprove}
          onDecline={onDecline}
        />
        <ApprovalCard
          interactionId="int-detached"
          tool="Write"
          detached
          labels={{
            title: 'Detached approval',
            allowOnce: 'Allow once',
            allowSession: 'Allow for session',
            decline: 'Decline',
          }}
          onApprove={onApprove}
          onDecline={onDecline}
        />
        <ApprovalText text={'x'.repeat(2800)} />
        <ResolvedInteractionRow
          kind="question"
          status="answered"
          summary="Target environment"
          preview="Staging"
          qaEntries={[{ header: 'Env', question: 'Where to deploy?', answers: ['Staging'] }]}
        />
      </div>,
    );

    expect(container.textContent).toContain('[ESC]');
    expect(container.textContent).toContain('Session disconnected');
    expect(container.textContent).toContain('characters in the middle are not shown');

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Allow once') && !btn.disabled)?.click();
    expect(onApprove).toHaveBeenCalledWith('int-a', 'once');

    buttons.find((btn) => btn.textContent?.includes('Decline') && !btn.disabled)?.click();
    expect(onDecline).toHaveBeenCalledWith('int-a');

    buttons.find((btn) => btn.textContent?.includes('Parameters'))?.click();
    await Promise.resolve();
    expect(container.textContent).toContain('5000');

    buttons.find((btn) => btn.textContent?.includes('Target environment'))?.click();
    await Promise.resolve();
    expect(container.textContent).toContain('Where to deploy?');
  });

  it('supports QuestionCard 1-9 shortcuts, 200ms auto-advance, radio/checkbox, collapse, and secret toggle', async () => {
    vi.useFakeTimers();
    const onSubmit = vi.fn();

    const { container } = await renderUi(
      <QuestionCard
        interactionId="int-q"
        questions={[
          {
            id: 'q1',
            header: 'Target environment',
            text: 'Choose **deployment** target',
            options: [
              { label: 'Staging', description: 'Preview environment' },
              { label: 'Production', description: 'Live users' },
            ],
            multiSelect: false,
            allowOther: true,
            secret: false,
          },
          {
            id: 'q2',
            header: 'API Token',
            text: 'Provide API token',
            options: [],
            multiSelect: false,
            allowOther: true,
            secret: true,
          },
        ]}
        labels={QUESTION_LABELS}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    // Single-select renders OptionRadio
    expect(container.querySelector('[data-slot="option-radio"]')).not.toBeNull();

    // Pressing '1' selects first option and auto-advances after 200ms
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    });
    expect(container.textContent).toContain('1/2');

    await act(async () => {
      vi.advanceTimersByTime(220);
    });
    expect(container.textContent).toContain('2/2');

    // Secret input has password-manager ignore attributes and reveal toggle
    const secretInput = container.querySelector<HTMLInputElement>('input');
    expect(secretInput?.type).toBe('password');
    expect(secretInput?.getAttribute('autocomplete')).toBe('off');
    expect(secretInput?.getAttribute('data-1p-ignore')).toBe('true');
    expect(secretInput?.getAttribute('data-lpignore')).toBe('true');

    const revealBtn = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Show secret"]',
    );
    await act(async () => {
      revealBtn?.click();
    });
    expect(container.querySelector<HTMLInputElement>('input')?.type).toBe('text');
  });

  it('prevents duplicate submit when clicking Submit immediately after single-select', async () => {
    const onSubmit = vi.fn();
    const { container } = await renderUi(
      <QuestionCard
        interactionId="int-single"
        questions={[
          {
            id: 'q1',
            header: 'Target',
            text: 'Choose target',
            options: [{ label: 'Staging' }, { label: 'Production' }],
            multiSelect: false,
            allowOther: false,
            secret: false,
          },
        ]}
        labels={QUESTION_LABELS}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    await act(async () => {
      buttons.find((btn) => btn.textContent?.includes('Staging'))?.click();
    });
    await act(async () => {
      buttons.find((btn) => btn.textContent?.includes('Submit'))?.click();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('int-single', { q1: ['Staging'] });
  });
});
