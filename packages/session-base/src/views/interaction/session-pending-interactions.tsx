import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationInteraction } from './conversation-interaction';
import { ConversationQuestions } from './conversation-questions';
import { focusInteraction } from './interaction-target';

export const SessionPendingInteractions = observer(function SessionPendingInteractions({
  sessionKey,
  readOnly = false,
  onDismissFocus,
}: {
  readonly sessionKey: string;
  readonly readOnly?: boolean;
  readonly onDismissFocus: () => void;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const session = service.session(sessionKey);
  const select = usePersistCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.value;
    service.selectQuestion(sessionKey, id);
    focusInteraction(sessionKey, id);
  });
  if (readOnly || !session) {
    return null;
  }
  const approvals = session.pendingApprovalIds.filter(
    (id) => !session.interactions.get(id)?.interaction.detached,
  );
  const active = session.activeQuestionId;
  const questions = session.pendingQuestionIds.filter(
    (id) => id === active || !session.interactions.get(id)?.interaction.detached,
  );
  return (
    <>
      {approvals.length > 0 && (
        <section
          className="baton-scrollbar grid max-h-52 min-w-0 gap-2 overflow-auto rounded-lg"
          aria-label={t('pendingApprovalsRegion')}
        >
          {approvals.map((interactionId) => (
            <ConversationInteraction
              key={interactionId}
              interactionId={interactionId}
              sessionKey={sessionKey}
            />
          ))}
        </section>
      )}
      {questions.length > 1 && (
        <fieldset className="flex flex-wrap gap-2" aria-label={t('questionsRegion')}>
          {questions.map((id, index) => (
            <Button
              key={id}
              value={id}
              size="xs"
              variant="outline"
              aria-pressed={id === active}
              onClick={select}
            >
              {t('selectQuestionRequest', { number: index + 1 })}
            </Button>
          ))}
        </fieldset>
      )}
      {active && (
        <ConversationQuestions
          key={interactionKey(sessionKey, active)}
          sessionKey={sessionKey}
          interactionId={active}
          onDismissFocus={onDismissFocus}
        />
      )}
    </>
  );
});

function interactionKey(sessionKey: string, interactionId: string): string {
  return JSON.stringify([sessionKey, interactionId]);
}
