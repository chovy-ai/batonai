import { useService } from '@batonai/bedrock/di/react';
import { SessionInteraction as ConversationInteraction } from '@batonai/session-base/views';
import { useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { RefObject } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { conversationMessages } from '../i18n';
import { ConversationDelegationStatus } from './conversation-delegation-status';
import { ConversationRunningTasks } from './conversation-running-tasks';

interface ConversationDockProps {
  readonly conversationId: string;
  readonly editorRef: RefObject<ComposerEditorHandle | null>;
  readonly readOnly?: boolean;
  readonly blockedReason?: string;
}

export const ConversationDock = observer(function ConversationDock({
  conversationId,
  editorRef,
  readOnly,
  blockedReason,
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
                sessionKey={`conversation:${conversationId}`}
              />
            ))}
          </section>
        )}
        <ConversationRunningTasks conversationId={conversationId} />
        <ConversationDelegationStatus conversationId={conversationId} />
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
