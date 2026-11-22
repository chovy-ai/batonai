import {
  Avatar,
  ClampedContent,
  ConversationMarkdown,
  PageHeader,
  Stepper,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CollectionExample } from './collection-example';
import { FlowExample, flowSteps } from './flow-example';
import { GuideExample } from './guide-example';
import { instructions } from './sample-documents';

const meta = { title: 'Components/Agent UI/Layout' } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const CollectionList: Story = {
  render: () => (
    <div className="flex h-182 w-full max-w-244">
      <CollectionExample reference />
    </div>
  ),
};
export const CollectionInteraction: Story = {
  render: () => <CollectionExample />,
};
export const CollectionLoading: Story = {
  render: () => <CollectionExample loading />,
};
export const GuideEmptyStateStory: Story = {
  name: 'Guide Empty State',
  render: () => (
    <div className="flex h-170 w-full max-w-244 border border-border bg-card">
      <GuideExample kind="agent" />
    </div>
  ),
};
export const SkillGuide: Story = {
  render: () => (
    <div className="flex h-170 w-full max-w-244 border border-border bg-card">
      <GuideExample kind="skill" />
    </div>
  ),
};
export const CarouselStory: Story = {
  name: 'Carousel',
  render: () => (
    <div className="p-4">
      <GuideExample kind="carousel" />
    </div>
  ),
};
export const FlowShell: Story = {
  render: () => <FlowExample />,
};
export const FlowConfiguration: Story = {
  render: () => <FlowExample initialStep={1} />,
};
export const StepperStory: Story = {
  name: 'Stepper',
  render: () => (
    <div className="flex h-12 w-fit items-center px-4">
      <Stepper steps={flowSteps} current={1} />
    </div>
  ),
};
export const ClampedContentStory: Story = {
  name: 'Clamped Content',
  render: () => (
    <div className="w-full max-w-157">
      <ClampedContent>
        <ConversationMarkdown text={instructions} appearance="document" />
      </ClampedContent>
    </div>
  ),
};

const agentTrail = [{ label: '智能体', href: '/agents' }];
export const AgentDetailHeader: Story = {
  render: () => (
    <div className="w-full max-w-244 space-y-6 bg-card">
      <PageHeader
        variant="detail"
        breadcrumbs={agentTrail}
        title="代码审查员"
        currentIcon={<Avatar name="代码审查员" fallback="🌈" size="xs" decorative />}
      />
      <div className="flex items-center gap-3 px-6 pb-6">
        <Avatar name="代码审查员" fallback="🌈" size="detail" decorative />
        <h1 className="text-title font-semibold">代码审查员</h1>
      </div>
    </div>
  ),
};
