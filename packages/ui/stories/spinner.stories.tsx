import { Spinner } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = { title: 'Controls/Spinner', component: Spinner } satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <Spinner size="xs" />
      <Spinner size="sm" />
      <Spinner size="md" />
      <Spinner size="lg" />
    </div>
  ),
};

export const Muted: Story = { args: { size: 'md', tone: 'muted' } };
