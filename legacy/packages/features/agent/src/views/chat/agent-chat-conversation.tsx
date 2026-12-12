import { useService } from '@batonai/bedrock/di/react';
import {
  DelegationComposer,
  DelegationEntry,
  DelegationRunningBar,
} from '@batonai/delegation-base/views';
import { SessionTranscript, useConversationQuoteSource } from '@batonai/session-base/views';
import { usePersistCallback } from '@batonai/ui';
import {
  type ComposerEditorHandle,
  ConversationLayout,
  ConversationSelection,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useRef } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { useAgentChatComposerContext } from './use-agent-chat-composer-context';

const slots = { delegation: DelegationEntry };

export const AgentChatConversation = observer(function AgentChatConversation({
  agentId,
  sessionId,
  tabScope,
}: {
  readonly agentId: string;
  readonly sessionId: string;
  readonly tabScope: object;
}) {
  const service = useService(IAgentService);
  const key = `agent-session:${sessionId}`;
  const chat = service.chats(agentId).sessions.get(sessionId);
  const readOnly = Boolean(
    service.agent(agentId)?.archivedAt ||
      chat?.archived ||
      service.chatSession(sessionId)?.sync.status === 'error',
  );
  const editorRef = useRef<ComposerEditorHandle>(null);
  const settings = useAgentChatComposerContext(agentId, sessionId);
  const quote = usePersistCallback((text: string) => {
    if (!readOnly) {
      service.setChatQuote(sessionId, text);
      editorRef.current?.focus({ preventScroll: true });
    }
  });
  const quoteSource = useConversationQuoteSource(key, quote);
  return (
    <ConversationLayout
      transcript={
        <ConversationSelection
          transcriptRef={quoteSource.transcriptRef}
          onQuote={readOnly ? undefined : quoteSource.capture}
        >
          <SessionTranscript
            sessionKey={key}
            tabScope={tabScope}
            editorRef={editorRef}
            slots={slots}
            readOnly={readOnly}
          />
        </ConversationSelection>
      }
      composer={
        <>
          <DelegationRunningBar kind="agent" id={sessionId} />
          <DelegationComposer
            sessionKey={key}
            readOnly={readOnly}
            context={settings}
            editorRef={editorRef}
            onJumpToQuote={quoteSource.jump}
          />
        </>
      }
    />
  );
});
