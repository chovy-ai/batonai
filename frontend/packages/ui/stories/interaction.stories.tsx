import { ApprovalCard, QuestionCard } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof ApprovalCard> = {
  title: 'Workspace/Interaction',
  component: ApprovalCard,
};

export default meta;

type Story = StoryObj<typeof ApprovalCard>;

const noop = () => undefined;

export const ApprovalAndQuestion: Story = {
  render: () => (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <ApprovalCard
        interactionId="a1"
        tool="Bash"
        command="pnpm build:storybook"
        cwd="/Users/demo/batonai"
        reason="Verify Storybook bundle builds cleanly."
        labels={{
          title: 'Permission requested',
          allowOnce: 'Allow once',
          allowSession: 'Allow for session',
          decline: 'Decline',
        }}
        onApprove={noop}
        onDecline={noop}
      />
      <QuestionCard
        interactionId="q1"
        questions={[
          {
            id: 'q1',
            header: 'Cleanup scope',
            text: 'Which legacy dependencies should be removed?',
            options: [
              { label: 'Unused UI deps only', description: 'Keep everything still referenced' },
              { label: 'Keep all', description: 'Defer dependency cleanup' },
            ],
            multiSelect: false,
            allowOther: true,
            secret: false,
          },
        ]}
        labels={{
          title: 'Question',
          otherPlaceholder: 'Write a custom answer…',
          secretPlaceholder: 'Enter secret value…',
          previous: 'Previous',
          next: 'Next',
          submit: 'Submit',
          cancel: 'Cancel',
        }}
        onSubmit={noop}
        onCancel={noop}
      />
    </div>
  ),
};
