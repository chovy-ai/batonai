import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConversationDelegationCard } from '../src/components';
import { Bot } from '../src/icons';

const meta = {
  title: 'Conversation/Delegation',
  component: ConversationDelegationCard,
  decorators: [
    (Story) => (
      <div className="w-162.5 max-w-full">
        <Story />
      </div>
    ),
  ],
  args: {
    title: '审查登录模块与错误恢复',
    provider: '代码审查员',
    targetLabel: '代码审查员',
    status: 'running',
    summary: '正在核对登录失败后的重试行为',
    icon: <Bot />,
    onOpen: () => {},
  },
} satisfies Meta<typeof ConversationDelegationCard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Queued: Story = { args: { status: 'queued', statusLabel: '排队中' } };
export const Running: Story = { args: { status: 'running', statusLabel: '进行中' } };
export const WaitingApproval: Story = { args: { status: 'pending', statusLabel: '等你确认' } };
export const WaitingAnswer: Story = { args: { status: 'pending', statusLabel: '等你回答' } };
export const WaitingParent: Story = { args: { status: 'pending', statusLabel: '等主会话回答' } };
export const Completed: Story = { args: { status: 'completed', statusLabel: '已完成' } };
export const Failed: Story = { args: { status: 'failed', statusLabel: '失败' } };
export const Interrupted: Story = { args: { status: 'interrupted', statusLabel: '已中断' } };
export const Cancelled: Story = { args: { status: 'interrupted', statusLabel: '已取消' } };
export const FollowUp: Story = {
  args: { compact: true, title: '继续检查重试路径', status: 'running', statusLabel: '进行中' },
};
const states = [
  ['queued', '排队中'],
  ['running', '进行中'],
  ['pending', '等你确认'],
  ['pending', '等你回答'],
  ['pending', '等主会话回答'],
  ['completed', '已完成'],
  ['failed', '失败'],
  ['interrupted', '已中断'],
  ['interrupted', '已取消'],
] as const;
export const AllStates: Story = {
  render: (args) => (
    <div className="grid gap-2">
      {states.map(([status, statusLabel]) => (
        <ConversationDelegationCard
          {...args}
          key={statusLabel}
          status={status}
          statusLabel={statusLabel}
        />
      ))}
      <ConversationDelegationCard {...args} compact title="继续检查重试路径" />
    </div>
  ),
};
