import type { Meta, StoryObj } from '@storybook/react-vite';
import { SettingsExample } from './settings-example';
import { SettingsFieldsExample } from './settings-fields-example';

const meta = { title: 'Components/Agent UI/Settings' } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const SettingsDialog: Story = { render: () => <SettingsExample /> };
export const SettingsMemory: Story = { render: () => <SettingsExample variant="memory" /> };
export const SettingsSkills: Story = { render: () => <SettingsExample variant="skills" /> };
export const SettingsMcp: Story = { render: () => <SettingsExample variant="mcp" /> };
export const AvatarPicker: Story = { render: () => <SettingsExample variant="avatar" /> };
export const KeyValueEditor: Story = { render: () => <SettingsExample variant="env" /> };
export const EnvironmentLocked: Story = { render: () => <SettingsExample variant="env-locked" /> };
export const KeyValueInteraction: Story = {
  render: () => (
    <div className="max-w-180">
      <SettingsFieldsExample variant="env-interaction" />
    </div>
  ),
};
export const ListEditor: Story = { render: () => <SettingsExample variant="args" /> };
export const ArgumentsEmpty: Story = { render: () => <SettingsExample variant="args-empty" /> };
export const ListInteraction: Story = {
  render: () => (
    <div className="max-w-180">
      <SettingsFieldsExample variant="args-interaction" />
    </div>
  ),
};
