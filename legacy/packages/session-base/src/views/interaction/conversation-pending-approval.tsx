import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationApproval } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

export const ConversationPendingApproval = observer(function ConversationPendingApproval({
  sessionKey,
  interactionId,
  inline,
  unavailable,
  continuation,
}: {
  readonly sessionKey: string;
  readonly interactionId: string;
  readonly inline?: boolean;
  readonly unavailable?: string;
  readonly continuation?: string;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const session = service.session(sessionKey);
  const entry = session?.interactions.get(interactionId);
  const saving = service.composer(sessionKey).savingQueueEdit;
  const approve = usePersistCallback(() =>
    service.answer(sessionKey, interactionId, { status: 'approved', scope: 'once' }),
  );
  const approveSession = usePersistCallback(() =>
    service.answer(sessionKey, interactionId, { status: 'approved', scope: 'session' }),
  );
  const decline = usePersistCallback(() =>
    service.answer(sessionKey, interactionId, { status: 'declined' }),
  );
  const request = entry?.interaction.request;
  if (!session || !entry || !request || 'questions' in request) {
    return null;
  }
  const decisions = request.decisions ?? ['once', 'declined'];
  const syncing = session?.sync.status !== 'live';
  const disabled = syncing || session.sending || session.answering || saving;
  const title = request.reason || request.tool || t('agentRequestsApproval');
  return (
    <div data-interaction-id={interactionId}>
      <ConversationApproval
        inline={inline}
        title={title}
        command={request.command}
        cwd={request.cwd}
        paths={request.paths}
        error={unavailable ? undefined : entry.error?.message}
        answering={entry.answering}
        disabled={disabled}
        onApprove={!unavailable && decisions.includes('once') ? approve : undefined}
        onDecline={!unavailable && decisions.includes('declined') ? decline : undefined}
        onApproveSession={
          !unavailable && decisions.includes('session') ? approveSession : undefined
        }
      />
      {(unavailable || syncing || decisions.length === 0 || continuation) && (
        <p className="px-1 text-caption text-muted-foreground">
          {unavailable ||
            (syncing && t('interactionReconnecting')) ||
            (decisions.length === 0 && t('approvalUnavailable')) ||
            continuation}
        </p>
      )}
    </div>
  );
});
