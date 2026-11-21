import type { Meta, StoryObj } from '@storybook/react-vite';
import { KanbanReferenceFixture } from './kanban-reference-fixture';

const meta = {
  title: 'Browser/Kanban Reference',
  component: KanbanReferenceFixture,
  tags: ['!dev'],
} satisfies Meta<typeof KanbanReferenceFixture>;

export default meta;
export const Board: StoryObj<typeof meta> = {};
export const Swimlanes: StoryObj<typeof meta> = { args: { swimlanes: true } };
