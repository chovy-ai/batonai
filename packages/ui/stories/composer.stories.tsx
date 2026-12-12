import {
  Button,
  ComposerAttachments,
  ComposerEditor,
  ComposerShell,
  ComposerTriggerMenu,
} from '@batonai/ui/components';
import { Paperclip, SendHorizontal } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta: Meta<typeof ComposerShell> = {
  title: 'Workspace/Composer',
  component: ComposerShell,
};

export default meta;

type Story = StoryObj<typeof ComposerShell>;

const noop = () => undefined;

export const Default: Story = {
  render: function DefaultStory() {
    const [text, setText] = useState('Inspect @packages/ui tokens');
    return (
      <div className="p-8">
        <ComposerShell
          cwd="/Users/demo/batonai"
          attachments={
            <ComposerAttachments
              items={[
                { id: '1', name: 'tokens.css', kind: 'path' },
                { id: '2', name: 'pasted-log.txt', kind: 'pasted', meta: '12 KB' },
              ]}
              removeLabel="Remove"
              onRemove={noop}
            />
          }
          editor={
            <ComposerEditor
              value={text}
              placeholder="Ask anything… Use @ for files or / for commands"
              onChange={setText}
              onSubmit={noop}
            />
          }
          leadingActions={
            <Button variant="ghost" size="icon-xs" aria-label="Attach file">
              <Paperclip className="size-3.5" />
            </Button>
          }
          trailingActions={
            <Button size="icon-xs" aria-label="Send">
              <SendHorizontal className="size-3.5" />
            </Button>
          }
        />
      </div>
    );
  },
};

export const WithTriggerMenu: Story = {
  render: () => (
    <div className="pt-44 p-8">
      <ComposerShell
        cwd="/Users/demo/batonai"
        triggerMenu={
          <ComposerTriggerMenu
            open={true}
            activeIndex={0}
            emptyLabel="No suggestions"
            items={[
              {
                id: 'compact',
                label: '/compact',
                description: 'Compact conversation',
                kind: 'command',
              },
              {
                id: 'skill:review',
                label: '/review',
                description: 'Code review skill',
                kind: 'skill',
              },
            ]}
            onSelect={noop}
          />
        }
        editor={
          <ComposerEditor value="/" placeholder="Ask anything…" onChange={noop} onSubmit={noop} />
        }
      />
    </div>
  ),
};
