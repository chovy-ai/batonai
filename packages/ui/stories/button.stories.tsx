import type { Meta, StoryObj } from '@storybook/react-vite';
import { ButtonWorkbench } from './button-workbench';

const meta = {
  title: 'Components/Button',
  tags: ['catalog'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;
export default meta;

export const Workbench: StoryObj<typeof meta> = { render: () => <ButtonWorkbench /> };
