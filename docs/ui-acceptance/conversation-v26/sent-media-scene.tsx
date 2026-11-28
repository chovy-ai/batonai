import {
  ConversationMessage,
  ConversationReferenceLink,
  ConversationSentAttachment,
} from '@batonai/ui/components';
import { noop } from './stream-fixtures';

export function SentMediaScene() {
  const theme = document.documentElement.dataset.theme;
  return (
    <main
      data-slot="sent-media-scene"
      style={{ width: 650, margin: 40, background: 'var(--baton-surface-canvas)' }}
    >
      <ConversationMessage
        label="Your message"
        variant="bubble"
        attachments={
          <div className="flex max-w-full flex-wrap justify-end gap-2">
            <ConversationSentAttachment
              name="Failure log"
              kind="pasted"
              previewText={'FAIL tool-entry.test.tsx\nExpected "tokens.css"…'}
              meta="6.4k chars"
              onOpen={noop}
            />
            <ConversationSentAttachment
              name="Screenshot"
              kind="image"
              previewUrl={`/docs/ui-acceptance/conversation-v26/media/sent-image-${theme}.svg`}
              onOpen={noop}
            />
            <ConversationSentAttachment
              name="Recording"
              kind="video"
              posterUrl={`/docs/ui-acceptance/conversation-v26/media/sent-video-${theme}.svg`}
              duration="0:14"
              onOpen={noop}
            />
          </div>
        }
        references={
          <>
            <ConversationSentAttachment name="schema-v3.sql" kind="file" onOpen={noop} />
            <ConversationReferenceLink
              kind="path"
              label="packages/ui/src/tokens.css"
              onOpen={noop}
            />
            <ConversationReferenceLink kind="session" label="Main GUI align" onOpen={noop} />
          </>
        }
      >
        <p>Compare the pasted failure log and 14s clip with the prior thread:</p>
      </ConversationMessage>
    </main>
  );
}
