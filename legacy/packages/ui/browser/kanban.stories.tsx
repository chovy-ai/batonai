import type { Meta, StoryObj } from '@storybook/react-vite';
import { KanbanExample } from '../stories/kanban-example';

const meta = {
  title: 'Browser/Kanban',
  component: KanbanExample,
  tags: ['!dev'],
} satisfies Meta<typeof KanbanExample>;

export default meta;
export const Columns: StoryObj<typeof meta> = {};
export const Swimlanes: StoryObj<typeof meta> = { args: { initialSwimlanes: true } };
export const ReadOnly: StoryObj<typeof meta> = { args: { readOnly: true } };
