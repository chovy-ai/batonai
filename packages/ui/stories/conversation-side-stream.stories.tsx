import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ConversationMarkdown,
  ConversationMessage,
  ConversationSideStream,
} from '../src/components';

const meta = {
  title: 'Conversation/Side stream',
  component: ConversationSideStream,
  decorators: [
    (Story) => (
      <div className="w-162.5 max-w-full">
        <Story />
      </div>
    ),
  ],
  args: {
    label: 'Side conversation',
    title: 'Side · Discuss ring-shadow fallback',
    meta: 'Side tab',
    backLabel: 'Back to side list',
    quote: 'Reply code blocks use subtle surface contrast so answers stay scannable',
    onBack: () => undefined,
    children: (
      <div className="grid gap-2 px-3.5 pb-3.5">
        <ConversationMessage label="User" variant="bubble">
          Should dark mode match the code surface?
        </ConversationMessage>
        <ConversationMarkdown text="Yes — use the shared code surface token." />
      </div>
    ),
  },
} satisfies Meta<typeof ConversationSideStream>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Quoted: Story = {};
export const WithoutQuote: Story = { args: { quote: undefined } };
