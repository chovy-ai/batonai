import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConversationQuestionActions } from '../src/components';

const meta = {
  title: 'Conversation/Question actions',
  component: ConversationQuestionActions,
  args: {
    confirmLabel: 'Confirm',
    skipLabel: 'Skip',
    onConfirm: () => undefined,
    onSkip: () => undefined,
  },
} satisfies Meta<typeof ConversationQuestionActions>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Secret: Story = { args: { tall: true } };
export const Answering: Story = { args: { tall: true, busy: true } };
