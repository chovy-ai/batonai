import { Button, RefreshIcon, Skeleton, Spinner } from '@batonai/ui/components';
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

export const LoadingAndRefresh: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled>
          <Spinner />
          正在提交…
        </Button>
        <Button variant="outline" size="sm">
          <RefreshIcon />
          刷新列表
        </Button>
        <Button variant="outline" size="sm">
          <RefreshIcon refreshing />
          同步中…
        </Button>
      </div>
      <div className="flex items-center gap-4 text-muted-foreground">
        <RefreshIcon size="xs" />
        <RefreshIcon size="sm" />
        <RefreshIcon size="md" />
        <RefreshIcon size="lg" refreshing />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton shape="block" className="h-4 w-48" />
        <Skeleton shape="pill" className="h-5 w-24" />
        <Skeleton shape="card" className="h-16 w-full" />
      </div>
    </div>
  ),
};
