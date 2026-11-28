import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationQuestionActions } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationQuestionField } from './conversation-question-field';

interface ConversationQuestionsProps {
  readonly conversationId: string;
  readonly interactionId: string;
}

export const ConversationQuestions = observer(function ConversationQuestions({
  conversationId,
  interactionId,
}: ConversationQuestionsProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const entry = service.conversation(conversationId)?.interactions.get(interactionId);
  const [page, setPage] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const change = usePersistCallback((id: string, value: readonly string[]) => {
    setAnswers((previous) => ({ ...previous, [id]: [...value] }));
  });
  const submit = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'answered', answers }),
  );
  const previous = usePersistCallback(() => setPage((index) => Math.max(0, index - 1)));
  const next = usePersistCallback(() => setPage((index) => index + 1));
  const cancel = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'cancelled' }),
  );
  const request = entry?.interaction.request;
  if (!entry || !request || !('questions' in request)) {
    return null;
  }
  const complete = request.questions.every(({ id }) => Boolean(answers[id]?.length));
  const current = request.questions[Math.min(page, request.questions.length - 1)];
  if (!current) {
    return null;
  }
  const last = page >= request.questions.length - 1;
  const ready = Boolean(answers[current.id]?.length) && !entry.answering;
  const inlineWithSingleInput = Boolean(
    current.multiSelect || current.allowOther || current.options.length === 0,
  );
  const actionButtons = (
    <ConversationQuestionActions
      confirmLabel={t(last ? 'confirm' : 'nextQuestion')}
      skipLabel={t('skip')}
      previousLabel={t('previousQuestion')}
      tall={current.secret}
      busy={entry.answering}
      confirmDisabled={!ready || (last && !complete)}
      onConfirm={last ? submit : next}
      onSkip={cancel}
      onPrevious={page > 0 ? previous : undefined}
    />
  );
  return (
    <section
      data-slot="conversation-questions"
      data-secret={current.secret}
      data-multi={current.multiSelect}
      aria-label={t('questionsRegion')}
      aria-keyshortcuts={ready ? 'Enter' : undefined}
      className="baton-conversation grid min-w-0 gap-0 rounded-(--baton-radius-sheet) bg-sidebar px-3 pt-2 pb-1 data-[secret=true]:px-3.5 data-[secret=true]:pt-2.5 data-[secret=true]:pb-2.75 data-[multi=true]:pt-2.25 data-[multi=true]:pb-0 ring-shadow-control"
    >
      <div className="grid min-w-0 gap-3.5">
        <ConversationQuestionField
          key={current.id}
          conversationId={conversationId}
          interactionId={interactionId}
          questionId={current.id}
          answer={answers[current.id]}
          enableDigitShortcuts
          inlineActions={inlineWithSingleInput ? actionButtons : undefined}
          onChange={change}
          onConfirm={ready ? (last ? (complete ? submit : undefined) : next) : undefined}
        />
      </div>
      {entry.error && (
        <p role="alert" className="text-caption text-destructive">
          {entry.error.message}
        </p>
      )}
    </section>
  );
});
