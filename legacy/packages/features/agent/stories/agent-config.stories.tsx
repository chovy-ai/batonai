import type { Meta, StoryObj } from '@storybook/react-vite';
import type { AgentSettingsSection } from '../src/views/settings/use-agent-settings';
import { prepareAgentConfigFixture } from './agent-config-fixture';
import { AgentConfigScene } from './agent-config-scene';
import { AgentCreateScene } from './agent-create-scene';

const meta = {
  title: 'Agent/Configuration v2',
  parameters: { layout: 'fullscreen' },
  loaders: [async ({ args }) => ({ fixture: await prepareAgentConfigFixture(args.scenario) })],
  render: (args, { loaded }) =>
    args.wizard ? (
      <AgentCreateScene fixture={loaded.fixture} />
    ) : (
      <AgentConfigScene initialSection={args.initialSection} fixture={loaded.fixture} />
    ),
} satisfies Meta<{
  initialSection?: AgentSettingsSection;
  scenario?: 'default' | 'empty' | 'archived' | 'long' | 'failures';
  wizard?: boolean;
}>;
export default meta;
type Story = StoryObj<typeof meta>;
export const DetailLight: Story = { globals: { theme: 'light' } };
export const DetailDark: Story = { globals: { theme: 'dark' } };
export const GeneralLight: Story = {
  args: { initialSection: 'general' },
  globals: { theme: 'light' },
};
export const GeneralDark: Story = {
  args: { initialSection: 'general' },
  globals: { theme: 'dark' },
};
export const SkillsLight: Story = {
  args: { initialSection: 'skills' },
  globals: { theme: 'light' },
};
export const SkillsDark: Story = { args: { initialSection: 'skills' }, globals: { theme: 'dark' } };
export const McpLight: Story = { args: { initialSection: 'mcp' }, globals: { theme: 'light' } };
export const McpDark: Story = { args: { initialSection: 'mcp' }, globals: { theme: 'dark' } };
export const MemoryLight: Story = {
  args: { initialSection: 'memory' },
  globals: { theme: 'light' },
};
export const MemoryDark: Story = { args: { initialSection: 'memory' }, globals: { theme: 'dark' } };

export const Empty: Story = { args: { scenario: 'empty' }, globals: { theme: 'light' } };
export const Archived: Story = {
  args: { scenario: 'archived', initialSection: 'general' },
  globals: { theme: 'light' },
};
export const LongText: Story = { args: { scenario: 'long' }, globals: { theme: 'dark' } };
export const Wizard: Story = { args: { wizard: true }, globals: { theme: 'light' } };

export const FailureRecovery: Story = {
  args: { scenario: 'failures', initialSection: 'general' },
  globals: { theme: 'light' },
};
