import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ConversationQueuedMessage, ConversationQueuedMessageActions } from '../src/components';
import { Bot, GripVertical } from '../src/icons';

const actions = {
  labels: {
    send: 'Send now',
    edit: 'Edit',
    remove: 'Remove',
    more: 'More',
    editing: 'Editing in the composer',
    cancel: 'Cancel',
  },
  onSend: fn(),
  onEdit: fn(),
  onRemove: fn(),
  onCancel: fn(),
  menu: [
    { id: 'up', label: 'Move up', onSelect: fn() },
    { id: 'down', label: 'Move down', onSelect: fn() },
    { id: 'side', label: 'Send to side', onSelect: fn() },
  ],
};

const meta = {
  title: 'Conversation/Queued message',
  component: ConversationQueuedMessage,
  decorators: [
    (Story) => (
      <div className="w-162.5 max-w-full p-6">
        <Story />
      </div>
    ),
  ],
  args: { text: 'Optimize usage panel: move Compact to top-right & stack meters' },
} satisfies Meta<typeof ConversationQueuedMessage>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Queued: Story = {
  args: {
    dragHandle: <GripVertical size={14} />,
    footer: <ConversationQueuedMessageActions {...actions} />,
  },
};
export const Editing: Story = {
  args: {
    editing: true,
    text: 'Keep tool calls muted gray instead of bold black in stream',
    footer: <ConversationQueuedMessageActions {...actions} editing timestamp="13:29" />,
  },
};
export const Wake: Story = {
  args: {
    readOnly: true,
    prefix: <Bot size={13} />,
    text: 'Wake: Subtask "SQLite migration" finished',
    badge: 'Daemon · Lock',
  },
};
