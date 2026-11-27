import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import type { RefObject } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { ConversationQueue } from '../composer/conversation-queue';
import { conversationMessages } from '../i18n';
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
  const t = useTranslator(conversationMessages);
  const conversation = useService(IAgentConversationService).conversation(conversationId);
  const approvals = conversation?.pendingApprovalIds.filter(
    (id) => !conversation.interactions.get(id)?.interaction.detached,
  );
  return (
    <div className="grid min-w-0 gap-2">
      <div className="grid min-w-0 gap-2 empty:hidden">
        {approvals && approvals.length > 0 && (
          <section
            className="baton-scrollbar grid max-h-48 min-w-0 overflow-auto rounded-lg"
            aria-label={t('pendingApprovalsRegion')}
          >
            {approvals.map((interactionId) => (
              <ConversationInteraction
                compact={approvals.length > 1}
                key={interactionId}
                interactionId={interactionId}
                conversationId={conversationId}
              />
            ))}
          </section>
        )}
        <ConversationDelegationStatus conversationId={conversationId} />
      </div>
      <ConversationQueue
        conversationId={conversationId}
        editorRef={editorRef}
        onTransfer={onTransferQueued}
      />
      <AgentMessageComposer
        id={conversationId}
        readOnly={readOnly}
        blockedReason={blockedReason}
        editorRef={editorRef}
      />
    </div>
  );
});
