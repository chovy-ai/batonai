import { Button } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = { title: 'Controls/Button', component: Button } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { children: '保存更改' } };

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button>默认</Button>
      <Button variant="secondary">次要</Button>
      <Button variant="outline">描边</Button>
      <Button variant="ghost">幽灵</Button>
      <Button variant="destructive">删除</Button>
    </div>
  ),
};
