import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationInteraction } from './conversation-interaction';

/** Approvals are independent of tool items and stay reachable beside the composer. */
export const SessionPendingApprovals = observer(function SessionPendingApprovals({
  sessionKey,
  readOnly = false,
}: {
  readonly sessionKey: string;
  readonly readOnly?: boolean;
}) {
  const t = useTranslator(conversationMessages);
  const session = useService(ISessionBaseService).session(sessionKey);
  const approvals = session?.pendingApprovalIds.filter(
    (id) => !session.interactions.get(id)?.interaction.detached,
  );
  if (readOnly || !approvals?.length) {
    return null;
  }
  return (
    <section
      className="baton-scrollbar grid max-h-48 min-w-0 overflow-auto rounded-lg"
      aria-label={t('pendingApprovalsRegion')}
    >
      {approvals.map((interactionId) => (
        <ConversationInteraction
          compact={approvals.length > 1}
          key={interactionId}
          interactionId={interactionId}
          sessionKey={sessionKey}
        />
      ))}
    </section>
  );
});
