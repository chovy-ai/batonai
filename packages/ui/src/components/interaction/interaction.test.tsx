import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ApprovalCard } from './approval-card';
import { QuestionCard } from './question-card';

describe('Interaction cards', () => {
  it('handles approval decisions and multi-question answers', async () => {
    const onApprove = vi.fn();
    const onDecline = vi.fn();
    const onSubmit = vi.fn();

    const { container } = await renderUi(
      <div>
        <ApprovalCard
          interactionId="int-a"
          tool="Bash"
          command="pnpm test"
          reason="Run test suite"
          labels={{
            title: 'Approval required',
            allowOnce: 'Allow once',
            allowSession: 'Allow for session',
            decline: 'Decline',
          }}
          onApprove={onApprove}
          onDecline={onDecline}
        />
        <QuestionCard
          interactionId="int-q"
          questions={[
            {
              id: 'q1',
              header: 'Target environment',
              text: 'Choose deployment target',
              options: [
                { label: 'Staging', description: 'Preview environment' },
                { label: 'Production', description: 'Live users' },
              ],
              multiSelect: false,
              allowOther: true,
              secret: false,
            },
          ]}
          labels={{
            title: 'Question',
            otherPlaceholder: 'Other answer…',
            secretPlaceholder: 'Enter secret…',
            previous: 'Previous',
            next: 'Next',
            submit: 'Submit',
            cancel: 'Cancel',
          }}
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />
      </div>,
    );

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Allow once'))?.click();
    expect(onApprove).toHaveBeenCalledWith('int-a', 'once');

    buttons.find((btn) => btn.textContent?.includes('Decline'))?.click();
    expect(onDecline).toHaveBeenCalledWith('int-a');

    buttons.find((btn) => btn.textContent?.includes('Staging'))?.click();
    await Promise.resolve();
    buttons.find((btn) => btn.textContent?.includes('Submit'))?.click();
    expect(onSubmit).toHaveBeenCalledWith('int-q', { q1: ['Staging'] });
  });
});
