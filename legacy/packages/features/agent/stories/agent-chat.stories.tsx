import type { Meta, StoryObj } from '@storybook/react-vite';
import { AgentChatScene } from './agent-chat-scene';
import { prepareAgentConfigFixture } from './agent-config-fixture';

const meta = {
  title: 'Agent/Chat',
  parameters: { layout: 'fullscreen' },
  loaders: [
    async ({ args }) => ({
      fixture: await prepareAgentConfigFixture(
        args.scenario ?? (args.newChat ? 'chat-new' : 'chat'),
      ),
    }),
  ],
  render: (args, { loaded }) => <AgentChatScene fixture={loaded.fixture} newChat={args.newChat} />,
} satisfies Meta<{
  newChat?: boolean;
  scenario?:
    | 'delegation-approval'
    | 'delegation-question'
    | 'standalone-approval'
    | 'archived-approval';
}>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Conversation: Story = {};
export const NewChat: Story = { args: { newChat: true } };

export const DelegationApproval: Story = { args: { scenario: 'delegation-approval' } };
export const DelegationQuestion: Story = { args: { scenario: 'delegation-question' } };

export const StandaloneApproval: Story = { args: { scenario: 'standalone-approval' } };
export const ArchivedApproval: Story = { args: { scenario: 'archived-approval' } };
