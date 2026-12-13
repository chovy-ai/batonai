import { Button, InlineButton } from '@batonai/ui/components';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = { title: 'Controls/Button', component: Button } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { children: '保存更改' } };

export const Variants: Story = {
  render: () => (
    <div className="flex max-w-2xl flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button>默认</Button>
        <Button variant="secondary">次要</Button>
        <Button variant="outline">
          <Settings />
          描边
        </Button>
        <Button variant="ghost">
          <Sparkles />
          幽灵
        </Button>
        <Button variant="ghost-muted">弱化幽灵</Button>
        <Button variant="link">链接样式</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="destructive">
          <Trash2 />
          删除
        </Button>
        <Button variant="destructive-outline">危险描边</Button>
        <Button variant="ghost-destructive">危险幽灵</Button>
        <Button variant="warning-outline">警告描边</Button>
        <Button variant="ghost-warning">警告幽灵</Button>
        <Button variant="glass">毛玻璃</Button>
      </div>
      <div className="relative flex h-20 items-center justify-center gap-3 overflow-hidden rounded-lg bg-scrim/80 px-12">
        <Button
          variant="media-navigation"
          size="icon-sm"
          className="left-2"
          aria-label="上一张媒体"
        >
          <ChevronLeft />
        </Button>
        <Button variant="overlay" size="sm">
          覆盖层操作
        </Button>
        <Button variant="media-close" size="icon-sm-pill" aria-label="关闭预览">
          <X />
        </Button>
        <Button
          variant="media-navigation"
          size="icon-sm"
          className="right-2"
          aria-label="下一张媒体"
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  ),
};

export const SizesAndInline: Story = {
  render: () => (
    <div className="flex max-w-2xl flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="xl">超大按钮</Button>
        <Button size="lg">大号按钮</Button>
        <Button size="default">默认尺寸</Button>
        <Button size="sm">小号按钮</Button>
        <Button size="compact" variant="outline">
          紧凑尺寸
        </Button>
        <Button size="xs" variant="outline">
          超小按钮
        </Button>
        <Button size="micro" variant="outline">
          微型
        </Button>
        <Button size="sm-pill" variant="outline">
          小号胶囊
        </Button>
        <Button size="xs-pill" variant="secondary">
          超小胶囊
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-xl" aria-label="超大图标">
          <Plus />
        </Button>
        <Button variant="outline" size="icon-lg" aria-label="大号图标">
          <Plus />
        </Button>
        <Button variant="outline" size="icon" aria-label="默认图标">
          <Search />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="小号图标">
          <Download />
        </Button>
        <Button variant="outline" size="icon-sm-pill" aria-label="小号圆形图标">
          <Download />
        </Button>
        <Button variant="outline" size="icon-xs" aria-label="超小图标">
          <Settings />
        </Button>
        <Button variant="outline" size="icon-xs-pill" aria-label="超小圆形图标">
          <Settings />
        </Button>
        <Button variant="outline" size="icon-micro" aria-label="微型图标">
          <X />
        </Button>
        <Button variant="ghost" size="icon-tiny" aria-label="极小图标">
          <X />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled>已禁用默认</Button>
        <Button variant="outline" aria-disabled="true">
          不可用描边
        </Button>
        <Button size="sm-multiline" variant="outline" className="max-w-40">
          支持多行折行的小号按钮文案
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <InlineButton>默认行内按钮</InlineButton>
        <InlineButton tone="muted">次要行内按钮</InlineButton>
        <InlineButton tone="destructive">危险行内按钮</InlineButton>
        <InlineButton tone="picker">选择器行内按钮</InlineButton>
        <InlineButton disabled>禁用行内按钮</InlineButton>
      </div>
    </div>
  ),
};
