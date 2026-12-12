import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConversationQueueStatus } from '../src/components';

const meta = {
  title: 'Conversation/Queue status',
  component: ConversationQueueStatus,
  decorators: [
    (Story) => (
      <div className="w-162.5 max-w-full">
        <Story />
      </div>
    ),
  ],
  args: {
    kind: 'paused',
    title: 'Queue paused',
    description: 'Paused after previous turn failed',
    actionLabel: 'Resume',
    onAction: () => undefined,
  },
} satisfies Meta<typeof ConversationQueueStatus>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Paused: Story = {};
export const Editing: Story = {
  args: {
    kind: 'editing',
    title: 'Editing #2',
    description: 'Re-send updates original slot in-place',
    actionLabel: 'Save ↵',
    cancelLabel: 'Cancel',
    onCancel: () => undefined,
  },
};
export const Switching: Story = { args: { disabled: true } };
