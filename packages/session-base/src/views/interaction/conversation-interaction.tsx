import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Banner, Button } from '@batonai/ui/components';
import { Question, ShieldWarning } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationInteractionResult } from './conversation-interaction-result';
import { ConversationPendingApproval } from './conversation-pending-approval';
import { focusInteraction } from './interaction-target';

interface ConversationInteractionProps {
  readonly sessionKey: string;
  readonly interactionId: string;
  readonly inline?: boolean;
  readonly readOnly?: boolean;
}

export const ConversationInteraction = observer(function ConversationInteraction({
  sessionKey,
  interactionId,
  inline,
  readOnly,
}: ConversationInteractionProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const session = service.session(sessionKey);
  const entry = session?.interactions.get(interactionId);
  const openQuestion = usePersistCallback(() => {
    service.selectQuestion(sessionKey, interactionId);
    focusInteraction(sessionKey, interactionId);
  });

  if (!entry) {
    return null;
  }
  const { kind, request, status, detached } = entry.interaction;
  if (status !== 'pending') {
    const Note = service.slots(sessionKey).interactionNote;
    return (
      <div data-interaction-id={interactionId}>
        <ConversationInteractionResult sessionKey={sessionKey} interactionId={interactionId} />
        {Note && <Note sessionKey={sessionKey} itemId={interactionId} />}
      </div>
    );
  }

  const unavailable = entry.closed
    ? t('interactionUnavailable')
    : detached
      ? t('detached')
      : readOnly
        ? t('interactionReadOnly')
        : undefined;
  if (detached) {
    return (
      <div data-interaction-id={interactionId}>
        <Banner
          appearance="conversation"
          variant="neutral"
          icon={kind === 'approval' ? <ShieldWarning size={16} /> : <Question size={16} />}
          title={t(kind === 'approval' ? 'detachedApproval' : 'detachedQuestion')}
          description={t('detachedApprovalDescription')}
          meta={unavailable}
        />
      </div>
    );
  }
  if ('questions' in request) {
    return (
      <div
        data-slot="conversation-question-request"
        data-interaction-id={interactionId}
        className="baton-conversation flex min-w-0 flex-wrap items-center gap-2 px-1 text-stream-label"
      >
        <Question size={16} aria-hidden="true" className="shrink-0 text-subtle-foreground" />
        <span className="min-w-0 flex-1 wrap-anywhere">
          {request.questions[0]?.text || request.questions[0]?.header || t('questionsRegion')}
        </span>
        {unavailable ? (
          <span className="text-caption text-muted-foreground">{unavailable}</span>
        ) : (
          request.questions.length > 0 && (
            <Button size="xs" variant="outline" onClick={openQuestion}>
              {t('openQuestion')}
            </Button>
          )
        )}
      </div>
    );
  }
  return (
    <ConversationPendingApproval
      sessionKey={sessionKey}
      interactionId={interactionId}
      inline={inline}
      unavailable={unavailable}
    />
  );
});
