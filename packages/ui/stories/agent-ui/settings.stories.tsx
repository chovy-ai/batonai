import type { Meta, StoryObj } from '@storybook/react-vite';
import { SettingsExample } from './settings-example';

const meta = { title: 'Components/Agent UI/Settings' } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const SettingsDialog: Story = {
  render: () => (
    <div className="p-4">
      <SettingsExample variant="settings" />
    </div>
  ),
};
export const AvatarPicker: Story = {
  render: () => (
    <div className="p-4">
      <SettingsExample variant="avatar" />
    </div>
  ),
};
export const KeyValueEditor: Story = {
  render: () => (
    <div className="max-w-3xl p-4">
      <SettingsExample variant="env" />
    </div>
  ),
};
export const ListEditor: Story = {
  render: () => (
    <div className="max-w-3xl p-4">
      <SettingsExample variant="args" />
    </div>
  ),
};
