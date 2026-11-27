import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Banner, ConversationApproval } from '@batonai/ui/components';
import { ShieldWarning } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationInteractionResult } from './conversation-interaction-result';
import { ConversationQuestions } from './conversation-questions';

interface ConversationInteractionProps {
  readonly conversationId: string;
  readonly interactionId: string;
  readonly compact?: boolean;
}

export const ConversationInteraction = observer(function ConversationInteraction({
  conversationId,
  interactionId,
  compact,
}: ConversationInteractionProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const entry = conversation?.interactions.get(interactionId);
  const pending =
    conversation?.pendingApprovalIds.filter(
      (id) => !conversation.interactions.get(id)?.interaction.detached,
    ) ?? [];
  const position = pending.indexOf(interactionId);
  const approve = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'approved', scope: 'once' }),
  );
  const approveSession = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'approved', scope: 'session' }),
  );
  const decline = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'declined' }),
  );
  if (!entry) {
    return null;
  }
  const { request, status, detached } = entry.interaction;
  if (detached) {
    return (
      <div className="[&_p]:text-stream-detail [&_[data-slot=banner-description]]:text-interaction">
        <Banner
          appearance="conversation"
          variant="neutral"
          icon={<ShieldWarning size={13.5} />}
          title={t('detachedApproval')}
          description={t('detachedApprovalDescription')}
          meta={
            <span className="rounded-sm bg-muted px-2 py-0.5 text-stream-chip font-semibold">
              {t('detached')}
            </span>
          }
        />
      </div>
    );
  }
  if (status !== 'pending') {
    return (
      <ConversationInteractionResult
        conversationId={conversationId}
        interactionId={interactionId}
      />
    );
  }
  if ('questions' in request) {
    return <ConversationQuestions conversationId={conversationId} interactionId={interactionId} />;
  }
  return (
    <ConversationApproval
      title={request.reason || request.tool || t('agentRequestsApproval')}
      command={request.command}
      cwd={request.cwd}
      paths={request.paths}
      error={entry.error?.message}
      answering={entry.answering}
      compact={compact}
      position={compact && position >= 0 ? `${position + 1}/${pending.length}` : undefined}
      onApprove={approve}
      onDecline={decline}
      onApproveSession={approveSession}
    />
  );
});
