import { useMemo, useState } from 'react';
import { usePersistCallback } from '../src';
import {
  Button,
  ConversationComposer,
  ConversationLayout,
  ConversationMarkdown,
  ConversationQueuedMessage,
  ConversationQueueList,
  ConversationSceneTransition,
  ConversationTurnBlock,
  ConversationWelcome,
  ConversationWorkDisclosure,
  ConversationWorkToggle,
} from '../src/components';

export function ConversationMotionFlowFixture() {
  const [active, setActive] = useState(false);
  const [text, setText] = useState('A new conversation');
  const [reply, setReply] = useState('Kept paragraph.\n\nReply');
  const [queue, setQueue] = useState(['first', 'second']);
  const [workOpen, setWorkOpen] = useState(true);
  const start = usePersistCallback(() => {
    setActive(true);
    setText('');
  });
  const append = usePersistCallback(() => setReply((value) => `${value} chunk`));
  const reorder = usePersistCallback(() => setQueue((value) => [...value].reverse()));
  const action = useMemo(
    () => ({ label: 'Send', status: 'ready' as const, onActivate: start }),
    [],
  );
  const composer = (
    <ConversationComposer
      label="Message"
      value={text}
      onValueChange={setText}
      submitAction={action}
      header={active ? undefined : <span>Workspace context</span>}
    />
  );
  return (
    <div className="w-200 bg-background text-foreground">
      <Button onClick={append}>Append streamed text</Button>
      <div className="h-150">
        <ConversationSceneTransition scene={active ? 'active' : 'draft'} promoteDraft={active}>
          {active ? (
            <ConversationLayout
              composer={composer}
              transcript={
                <div className="flex flex-col gap-4 p-5">
                  <ConversationTurnBlock>
                    <ConversationWorkToggle
                      label="Worked for 48s"
                      open={workOpen}
                      onOpenChange={setWorkOpen}
                    />
                    <ConversationWorkDisclosure open={workOpen}>
                      <div className="h-12">
                        <Button>Inspect output</Button>
                      </div>
                    </ConversationWorkDisclosure>
                    <ConversationMarkdown text={reply} streaming />
                  </ConversationTurnBlock>
                  <ConversationQueueList>
                    {queue.map((id) => (
                      <li key={id} data-submission-id={id}>
                        <ConversationQueuedMessage
                          text={`Queued ${id}`}
                          footer={<Button onClick={reorder}>Move {id}</Button>}
                        />
                      </li>
                    ))}
                  </ConversationQueueList>
                </div>
              }
            />
          ) : (
            <ConversationWelcome title="Ready when you are." composer={composer} />
          )}
        </ConversationSceneTransition>
      </div>
    </div>
  );
}
