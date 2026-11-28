import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConfigControlsExample } from './config-controls-example';

const meta = {
  title: 'Components/Agent UI/Config Controls',
  component: ConfigControlsExample,
} satisfies Meta<typeof ConfigControlsExample>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Light: Story = { globals: { theme: 'light' } };
export const Dark: Story = { globals: { theme: 'dark' } };
