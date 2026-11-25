import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import type { RefObject } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { ConversationQueue } from '../composer/conversation-queue';
import { ConversationInteraction } from '../interaction/conversation-interaction';
import { ConversationDelegationStatus } from './conversation-delegation-status';

interface ConversationDockProps {
  readonly conversationId: string;
  readonly editorRef: RefObject<HTMLTextAreaElement | null>;
  readonly readOnly?: boolean;
  readonly blockedReason?: string;
  readonly onTransferQueued?: (submissionId: string, revision: number) => void;
}

export const ConversationDock = observer(function ConversationDock({
  conversationId,
  editorRef,
  readOnly,
  blockedReason,
  onTransferQueued,
}: ConversationDockProps) {
  const conversation = useService(IAgentConversationService).conversation(conversationId);
  const approvals = conversation?.pendingApprovalIds.filter(
    (id) => !conversation.interactions.get(id)?.interaction.detached,
  );
  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="grid min-w-0 divide-y divide-divider">
        {approvals && approvals.length > 0 && (
          <section
            className="baton-scrollbar grid max-h-48 min-w-0 divide-y divide-divider overflow-auto"
            aria-label="待授权请求"
          >
            {approvals.map((interactionId) => (
              <ConversationInteraction
                key={interactionId}
                interactionId={interactionId}
                conversationId={conversationId}
              />
            ))}
          </section>
        )}
        <ConversationDelegationStatus conversationId={conversationId} />
        <ConversationQueue
          conversationId={conversationId}
          editorRef={editorRef}
          onTransfer={onTransferQueued}
        />
      </div>
      <AgentMessageComposer
        id={conversationId}
        readOnly={readOnly}
        blockedReason={blockedReason}
        editorRef={editorRef}
      />
    </div>
  );
});
