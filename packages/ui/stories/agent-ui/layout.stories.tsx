import { Button, Carousel, ClampedContent, GuideEmptyState, Stepper } from '@batonai/ui/components';
import { BookOpenText, Bot } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CollectionExample } from './collection-example';
import { FlowExample, flowSteps } from './flow-example';

const meta = { title: 'Components/Agent UI/Layout' } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const slides = [
  {
    id: 'agent',
    content: (
      <div className="flex min-h-28 items-center gap-3 rounded-lg border border-border bg-card p-4">
        <Bot size={24} aria-hidden="true" />
        <div>
          <p className="text-body font-medium">审查代码</p>
          <p className="text-label text-muted-foreground">使用本机 Provider 和技能</p>
        </div>
      </div>
    ),
  },
  {
    id: 'skill',
    content: (
      <div className="flex min-h-28 items-center gap-3 rounded-lg border border-border bg-card p-4">
        <BookOpenText size={24} aria-hidden="true" />
        <div>
          <p className="text-body font-medium">分配给智能体</p>
          <p className="text-label text-muted-foreground">在多个智能体中使用同一个技能</p>
        </div>
      </div>
    ),
  },
];

const instructions = [
  '先阅读有关改动的文件，确认预期的行为。',
  '运行最接近改动的测试，检查相关流程。',
  '比较测试结果与预期的行为。',
  '记录通过的检查，以及仍需要确认的场景。',
  '把结果交给需要继续处理的人。',
];

export const CollectionList: Story = {
  render: () => (
    <div className="p-4">
      <CollectionExample />
    </div>
  ),
};
export const CollectionLoading: Story = {
  render: () => (
    <div className="p-4">
      <CollectionExample loading />
    </div>
  ),
};
export const GuideEmptyStateStory: Story = {
  name: 'Guide Empty State',
  render: () => (
    <div className="p-4">
      <div className="rounded-xl border border-border bg-card">
        <GuideEmptyState
          label="智能体"
          title="创建第一个智能体"
          description="为本机 Provider 配置指令和技能。"
          action={<Button>创建智能体</Button>}
          illustration={<Carousel label="智能体示例" slides={slides} />}
        />
      </div>
    </div>
  ),
};
export const CarouselStory: Story = {
  name: 'Carousel',
  render: () => (
    <div className="w-full max-w-sm p-4">
      <Carousel label="智能体示例" slides={slides} />
    </div>
  ),
};
export const FlowShell: Story = {
  render: () => (
    <div className="p-4">
      <FlowExample />
    </div>
  ),
};
export const StepperStory: Story = {
  name: 'Stepper',
  render: () => (
    <div className="p-4">
      <Stepper steps={flowSteps} current={1} />
    </div>
  ),
};
export const ClampedContentStory: Story = {
  name: 'Clamped Content',
  render: () => (
    <div className="max-w-3xl p-4">
      <ClampedContent>
        <ol className="list-decimal space-y-2 pl-5 text-body">
          {instructions.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ol>
      </ClampedContent>
    </div>
  ),
};
