import type { Meta, StoryObj } from '@storybook/react-vite';
import { DocumentExample } from './document-example';

const meta = { title: 'Components/Agent UI/Documents' } satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const MarkdownEditor: Story = {
  render: () => (
    <div className="max-w-3xl p-4">
      <DocumentExample variant="markdown" />
    </div>
  ),
};
export const CodeEditor: Story = {
  render: () => (
    <div className="max-w-3xl p-4">
      <DocumentExample variant="code" />
    </div>
  ),
};
export const FileTree: Story = {
  render: () => (
    <div className="p-4">
      <DocumentExample variant="tree" />
    </div>
  ),
};
export const UnsavedBar: Story = {
  render: () => (
    <div className="max-w-3xl p-4">
      <DocumentExample variant="unsaved" />
    </div>
  ),
};
