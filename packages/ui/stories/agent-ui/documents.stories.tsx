import type { Meta, StoryObj } from '@storybook/react-vite';
import { DocumentExample } from './document-example';
import { MemoryExample } from './memory-example';

const meta = { title: 'Components/Agent UI/Documents' } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const MarkdownEditor: Story = {
  render: () => (
    <div className="w-full max-w-157">
      <DocumentExample variant="markdown" />
    </div>
  ),
};
export const SkillFileEditor: Story = {
  render: () => (
    <div className="flex h-112 w-full max-w-157 flex-col overflow-hidden rounded-lg border border-border">
      <DocumentExample variant="file" />
    </div>
  ),
};
export const CodeEditor: Story = {
  render: () => (
    <div className="w-full max-w-180">
      <MemoryExample editing />
    </div>
  ),
};
export const FileTree: Story = {
  render: () => (
    <div className="w-full max-w-64">
      <MemoryExample panelOnly />
    </div>
  ),
};
export const UnsavedBar: Story = {
  render: () => (
    <div className="w-full max-w-117">
      <DocumentExample variant="unsaved" />
    </div>
  ),
};
