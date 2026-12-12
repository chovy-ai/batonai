import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { Tabs } from '../src/components';

const meta = {
  title: 'Conversation/Resource tabs',
  component: Tabs,
  decorators: [
    (Story) => (
      <div className="flex h-60 w-95 max-w-full">
        <Story />
      </div>
    ),
  ],
  args: {
    label: 'Resources',
    appearance: 'resource',
    layout: 'fill',
    defaultValue: 'changes',
    items: [
      { value: 'changes', label: 'Changes', content: 'Changed files' },
      { value: 'files', label: 'Files', content: 'Workspace files' },
      { value: 'preview', label: 'Preview', content: 'File preview' },
    ],
  },
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Inspector: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const tab of canvas.getAllByRole('tab')) {
      const label = tab.firstElementChild;
      if (!(label instanceof HTMLElement)) {
        throw new Error('A resource tab must expose its label');
      }
      const range = document.createRange();
      range.selectNodeContents(label);
      await expect(label.getBoundingClientRect().width).toBeGreaterThanOrEqual(
        range.getBoundingClientRect().width,
      );
    }
    await userEvent.click(canvas.getByRole('tab', { name: 'Files' }));
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent('Workspace files');
    await userEvent.keyboard('{ArrowRight}');
    await expect(canvas.getByRole('tab', { name: 'Preview' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent('File preview');
  },
};
