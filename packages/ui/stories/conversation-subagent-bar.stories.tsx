import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConversationSubagentBar } from '../src/components';
import { ClaudeLogo, OpenAIBlossom } from '../src/icons';

const meta = {
  title: 'Conversation/Subagent bar',
  component: ConversationSubagentBar,
  decorators: [
    (Story) => (
      <div className="w-162.5 max-w-full">
        <Story />
      </div>
    ),
  ],
  args: {
    icon: <ClaudeLogo />,
    model: 'Claude Sonnet 4.6',
    effort: 'High',
    status: 'Completed · 19s',
    parentLabel: 'Open parent',
    onOpenParent: () => undefined,
  },
} satisfies Meta<typeof ConversationSubagentBar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Completed: Story = {};
export const Working: Story = {
  args: {
    icon: <OpenAIBlossom />,
    model: 'GPT-5.4 Codex',
    effort: 'xHigh',
    status: 'Working · 14s',
    working: true,
  },
};
