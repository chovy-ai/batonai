import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConversationSentAttachment } from '../src/components';

const meta = {
  title: 'Conversation/Sent attachment',
  component: ConversationSentAttachment,
  args: {
    name: 'Failure log',
    kind: 'pasted',
    previewText: 'FAIL tool-entry.test.tsx\nExpected "tokens.css"…',
    meta: '6.4k chars',
    onOpen: () => undefined,
  },
} satisfies Meta<typeof ConversationSentAttachment>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Pasted: Story = {};
export const File: Story = { args: { kind: 'file', name: 'schema-v3.sql' } };
export const ImageLoading: Story = {
  args: { kind: 'image', name: 'Screenshot', pendingLabel: 'Loading preview' },
};
export const ImageError: Story = {
  args: { kind: 'image', name: 'Screenshot', error: 'Unable to load preview' },
};
export const Video: Story = { args: { kind: 'video', name: 'Recording', duration: '0:14' } };
