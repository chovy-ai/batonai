import { AssistantMessageRow, UserMessageBubble } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof AssistantMessageRow> = {
  title: 'Workspace/Message',
  component: AssistantMessageRow,
};

export default meta;

type Story = StoryObj<typeof AssistantMessageRow>;

const noop = () => undefined;

export const ConversationPair: Story = {
  render: () => (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <UserMessageBubble
        text="Summarize the token changes in packages/ui."
        paths={[{ path: 'packages/ui/src/tokens.css', kind: 'file' }]}
      />
      <AssistantMessageRow
        text={
          'Updated semantic tokens:\n\n| Token | Purpose |\n| --- | --- |\n| `--baton-background` | Primary canvas background |\n| `--baton-accent` | Active hover surface |\n\n```css\n:root { --baton-radius-lg: 8px; }\n```'
        }
        onQuote={noop}
      />
    </div>
  ),
};
