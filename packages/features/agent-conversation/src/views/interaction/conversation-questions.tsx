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
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const change = usePersistCallback((id: string, value: readonly string[]) => {
    setAnswers((previous) => ({ ...previous, [id]: [...value] }));
  });
  const submit = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'answered', answers }),
  );
  const cancel = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'cancelled' }),
  );
  const request = entry?.interaction.request;
  if (!entry || !request || !('questions' in request)) {
    return null;
  }
  const complete = request.questions.every(({ id }) => Boolean(answers[id]?.length));
  const singleQuestion = request.questions.length === 1;
  const firstQuestion = singleQuestion ? request.questions[0] : undefined;
  const inlineWithSingleInput = Boolean(
    firstQuestion && (firstQuestion.allowOther || firstQuestion.options.length === 0),
  );
  const actionButtons = (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
      <Button size="xs" variant="ghost" onClick={cancel} disabled={entry.answering}>
        <span className="text-muted-foreground">{t('skip')}</span>
      </Button>
      <Button size="xs" variant="ghost" onClick={submit} disabled={!complete || entry.answering}>
        <span className="font-semibold text-foreground">{t('confirm')}</span>
        <span aria-hidden="true" className="font-mono text-foreground opacity-75">
          ↵
        </span>
      </Button>
    </div>
  );
  return (
    <section
      data-slot="conversation-questions"
      aria-label={t('questionsRegion')}
      className="grid min-w-0 gap-2.5 border-t border-divider py-2.5"
    >
      <div className="grid min-w-0 gap-3.5">
        {request.questions.map(({ id }) => (
          <ConversationQuestionField
            key={id}
            conversationId={conversationId}
            interactionId={interactionId}
            questionId={id}
            enableDigitShortcuts={singleQuestion}
            inlineActions={inlineWithSingleInput ? actionButtons : undefined}
            onChange={change}
            onConfirm={complete && !entry.answering ? submit : undefined}
          />
        ))}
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
