import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { ConversationToolDetails, ConversationToolTarget } from '../src/components';
import { Search } from '../src/icons';

const meta = {
  title: 'Conversation/Tool target',
  component: ConversationToolTarget,
  args: { target: 'ring-shadow-divider', query: true, context: 'in packages/ui/src' },
  decorators: [
    (Story) => (
      <div className="w-96 max-w-full">
        <ConversationToolDetails
          title="Search"
          icon={<Search />}
          detail={<Story />}
          summary="14 matches"
        />
      </div>
    ),
  ],
} satisfies Meta<typeof ConversationToolTarget>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Query: Story = {
  play: async ({ canvasElement }) => {
    const query = within(canvasElement).getByText('ring-shadow-divider');
    await expect(getComputedStyle(query).fontFamily).toContain('Menlo');
    await expect(query.getBoundingClientRect().height).toBe(18);
    await expect(query.getBoundingClientRect().width).toBe(149);
  },
};
export const File: Story = {
  args: { target: 'packages/ui/src/tokens.css', query: false, context: undefined },
};
