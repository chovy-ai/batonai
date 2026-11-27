import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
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
    <div
      className={`flex shrink-0 flex-wrap items-center justify-end gap-3 [&>button]:text-stream-detail [&>button:last-child]:gap-0.25 [&>button:not(:last-child)]:px-0 ${current.secret ? '[&>button]:h-7 [&>button:last-child]:min-w-20 [&>button:last-child]:px-3' : 'pe-0.5 [&>button]:h-6 [&>button:last-child]:px-2.75 [&>button:last-child]:text-micro'}`}
    >
      {page > 0 && (
        <Button size="xs" variant="ghost" onClick={previous} disabled={entry.answering}>
          {t('previousQuestion')}
        </Button>
      )}
      <Button size="xs" variant="ghost" onClick={cancel} disabled={entry.answering}>
        <span className="text-muted-foreground">{t('skip')}</span>
      </Button>
      <Button
        size="xs"
        variant="default"
        onClick={last ? submit : next}
        disabled={!ready || (last && !complete)}
      >
        <span className="font-semibold">{t(last ? 'confirm' : 'nextQuestion')}</span>
        <span aria-hidden="true" className="font-sans">
          ↵
        </span>
      </Button>
    </div>
  );
  return (
    <section
      data-slot="conversation-questions"
      data-secret={current.secret}
      data-multi={current.multiSelect}
      aria-label={t('questionsRegion')}
      className="baton-conversation grid min-w-0 gap-2 rounded-(--baton-radius-sheet) bg-sidebar px-2.5 py-2 data-[secret=true]:px-3 data-[multi=true]:pb-1.5 ring-shadow-control"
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
      {!inlineWithSingleInput && actionButtons}
    </section>
  );
});
