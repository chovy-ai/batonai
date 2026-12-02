import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button, ConversationComposer, MessageComposer, Textarea } from '../src/components';
import { Paperclip } from '../src/icons';
import { ComposerQueueEditExample } from './composer-queue-edit-example';
import { longConversationHistory } from './conversation-preview-turns';
import { MessageComposerWorkbench } from './message-composer-workbench';

interface WorkbenchArgs {
  fixture: 'default' | 'long-history';
}

const meta = {
  title: 'Components/智能体对话',
  id: 'components-message-composer',
  tags: ['catalog'],
  parameters: { controls: { disable: true } },
} satisfies Meta<WorkbenchArgs>;
export default meta;

export const Workbench: StoryObj<WorkbenchArgs> = {
  args: { fixture: 'default' },
  argTypes: { fixture: { table: { disable: true }, control: false } },
  // Browser tests exercise long histories through the same workbench.
  render: ({ fixture }) => (
    <MessageComposerWorkbench
      key={fixture}
      initialTurns={fixture === 'long-history' ? longConversationHistory : undefined}
    />
  ),
};

export const TaskComment: StoryObj = {
  render: () => (
    <div className="task-board-surface mx-auto w-full max-w-xl p-4">
      <MessageComposer
        label="Comment"
        appearance="comment"
        editor={
          <Textarea
            variant="dock-compact"
            aria-label="Comment"
            placeholder="Reply or @mention Claude Code to steer next turn…"
          />
        }
        tools={
          <Button size="icon-2xs" variant="ghost" aria-label="Add attachment">
            <Paperclip />
          </Button>
        }
        submitAction={{ label: 'Send comment', status: 'disabled', onActivate: () => undefined }}
      />
    </div>
  ),
};

export const QueueEdit: StoryObj = {
  render: () => <ComposerQueueEditExample />,
};

export const AttachmentRetry: StoryObj = {
  render: function AttachmentRetryExample() {
    const [failed, setFailed] = useState(true);
    return (
      <div className="mx-auto w-full max-w-185 p-4">
        <ConversationComposer
          label="Compose a message"
          value=""
          onValueChange={() => undefined}
          attachments={[
            {
              id: 'review-file',
              name: 'review.md',
              sizeBytes: 1024,
              uploadFailed: failed,
            },
          ]}
          onRetryAttachment={(id) => {
            if (id === 'review-file') {
              setFailed(false);
            }
          }}
          submitAction={{
            label: 'Send message',
            status: failed ? 'disabled' : 'ready',
            onActivate: () => undefined,
          }}
        />
      </div>
    );
  },
};

export const RunningFollowUp: StoryObj = {
  render: () => (
    <div className="mx-auto w-full max-w-185 p-4">
      <ConversationComposer
        label="Compose a follow-up"
        value="Check the test results."
        onValueChange={() => undefined}
        sendShortcut="modifier_enter"
        submitAction={{
          label: 'Steer current turn',
          status: 'ready',
          intent: 'send',
          onActivate: () => undefined,
        }}
        secondaryAction={{
          label: 'Queue for next turn',
          status: 'ready',
          intent: 'send',
          onActivate: () => undefined,
        }}
        stopAction={{ label: 'Stop', status: 'ready', intent: 'stop', onActivate: () => undefined }}
      />
    </div>
  ),
};
