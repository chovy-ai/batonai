import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConversationToolProvider } from '../src/components';

const meta = {
  title: 'Conversation/Tool provider',
  component: ConversationToolProvider,
  args: { name: 'github' },
  decorators: [
    (Story) => (
      <div className="baton-conversation">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConversationToolProvider>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Failed: Story = { args: { failed: true } };
export const Background: Story = { args: { name: 'BG TASK', kind: 'background' } };
