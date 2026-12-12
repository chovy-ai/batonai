import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Checkbox,
  Input,
  Kbd,
  Label,
  Separator,
  Switch,
  Textarea,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = { title: 'Controls/Overview' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const BasicControls: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-4 p-4">
      <Alert>
        <AlertTitle>本地服务已连接</AlertTitle>
        <AlertDescription>所有基础控件已同步至新主题体系。</AlertDescription>
      </Alert>
      <div className="flex items-center gap-2">
        <Badge>运行中</Badge>
        <Badge variant="outline">等待处理</Badge>
        <Kbd>⌘K</Kbd>
      </div>
      <Separator />
      <div className="flex flex-col gap-2">
        <Label htmlFor="story-input">对话标题</Label>
        <Input id="story-input" placeholder="输入标题…" />
        <Textarea placeholder="输入内容…" rows={3} />
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 text-sm">
          <Checkbox id="story-notify" defaultChecked />
          <Label htmlFor="story-notify">启用通知</Label>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Switch id="story-follow" defaultChecked />
          <Label htmlFor="story-follow">自动跟随滚动</Label>
        </div>
      </div>
    </div>
  ),
};
