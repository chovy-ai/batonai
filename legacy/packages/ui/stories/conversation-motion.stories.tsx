import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { usePersistCallback } from '../src';
import {
  Collapsible,
  ConversationArchivedSection,
  ConversationComposer,
  IconRail,
  IconRailItem,
  Spinner,
} from '../src/components';
import { MessageSquare, Search } from '../src/icons';
import { ConversationMotionFlowFixture } from './conversation-motion-flow-fixture';

const meta = { title: 'Conversation/Motion', parameters: { layout: 'fullscreen' } } satisfies Meta;
export default meta;

function MotionFixture() {
  const [active, setActive] = useState('conversation');
  const [archived, setArchived] = useState(false);
  const [running, setRunning] = useState(false);
  const [text, setText] = useState('A new message');
  const chooseConversation = usePersistCallback(() => setActive('conversation'));
  const chooseSearch = usePersistCallback(() => setActive('search'));
  const toggleRun = usePersistCallback(() => setRunning((value) => !value));
  const submit = useMemo(
    () => ({
      label: running ? 'Stop' : 'Send',
      intent: running ? ('stop' as const) : ('send' as const),
      status: 'ready' as const,
      onActivate: toggleRun,
    }),
    [running],
  );
  return (
    <div className="baton-conversation flex h-150 bg-background">
      <div className="w-13">
        <IconRail>
          <IconRailItem
            label="Conversations"
            icon={<MessageSquare />}
            active={active === 'conversation'}
            onClick={chooseConversation}
          />
          <IconRailItem
            label="Search"
            icon={<Search />}
            active={active === 'search'}
            onClick={chooseSearch}
          />
        </IconRail>
      </div>
      <div className="flex w-70 flex-col justify-end">
        <ConversationArchivedSection docked open={archived} onOpenChange={setArchived}>
          <div className="h-32">Archived conversations</div>
        </ConversationArchivedSection>
      </div>
      <div className="flex w-185 flex-col gap-4 p-4">
        <Collapsible title="Tool output" appearance="log-entry">
          <div className="h-32">Command results</div>
        </Collapsible>
        <Spinner aria-label="Running" />
        <ConversationComposer
          label="Message"
          value={text}
          onValueChange={setText}
          submitAction={submit}
        />
      </div>
    </div>
  );
}

export const Interactive: StoryObj<typeof meta> = { render: () => <MotionFixture /> };
export const ConversationFlow: StoryObj<typeof meta> = {
  render: () => <ConversationMotionFlowFixture />,
};
