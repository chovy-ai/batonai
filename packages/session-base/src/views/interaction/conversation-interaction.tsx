import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Banner, ConversationApproval } from '@batonai/ui/components';
import { ShieldWarning } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationInteractionResult } from './conversation-interaction-result';
import { ConversationQuestions } from './conversation-questions';

interface ConversationInteractionProps {
  readonly sessionKey: string;
  readonly interactionId: string;
  readonly compact?: boolean;
}

export const ConversationInteraction = observer(function ConversationInteraction({
  sessionKey,
  interactionId,
  compact,
}: ConversationInteractionProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const conversation = service.session(sessionKey);
  const entry = conversation?.interactions.get(interactionId);
  const pending =
    conversation?.pendingApprovalIds.filter(
      (id) => !conversation.interactions.get(id)?.interaction.detached,
    ) ?? [];
  const position = pending.indexOf(interactionId);
  const approve = usePersistCallback(() =>
    service.answer(sessionKey, interactionId, { status: 'approved', scope: 'once' }),
  );
  const approveSession = usePersistCallback(() =>
    service.answer(sessionKey, interactionId, { status: 'approved', scope: 'session' }),
  );
  const decline = usePersistCallback(() =>
    service.answer(sessionKey, interactionId, { status: 'declined' }),
  );
  if (!entry) {
    return null;
  }
  const { request, status, detached } = entry.interaction;
  if (detached) {
    return (
      <div>
        <Banner
          appearance="conversation"
          variant="neutral"
          icon={<ShieldWarning size={16} />}
          title={t('detachedApproval')}
          description={t('detachedApprovalDescription')}
          meta={
            <span className="flex h-5.5 items-center rounded-(--baton-radius-thumbnail) bg-muted px-2 text-stream-timestamp font-semibold">
              {t('detached')}
            </span>
          }
        />
      </div>
    );
  }
  if (status !== 'pending') {
    const Note = service.slots(sessionKey).interactionNote;
    return (
      <div>
        <ConversationInteractionResult sessionKey={sessionKey} interactionId={interactionId} />
        {Note && <Note sessionKey={sessionKey} itemId={interactionId} />}
      </div>
    );
  }
  if ('questions' in request) {
    return <ConversationQuestions sessionKey={sessionKey} interactionId={interactionId} />;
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
