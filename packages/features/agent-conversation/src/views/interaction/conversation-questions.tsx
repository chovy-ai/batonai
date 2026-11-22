import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationQuestionField } from './conversation-question-field';

interface ConversationQuestionsProps {
  readonly conversationId: string;
  readonly interactionId: string;
}

export const ConversationQuestions = observer(function ConversationQuestions({
  conversationId,
  interactionId,
}: ConversationQuestionsProps) {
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
  return (
    <Card>
      <CardHeader>
        <CardTitle>智能体需要你补充信息</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid min-w-0 gap-4">
          {request.questions.map(({ id }) => (
            <ConversationQuestionField
              key={id}
              conversationId={conversationId}
              interactionId={interactionId}
              questionId={id}
              onChange={change}
            />
          ))}
          {entry.error && (
            <p role="alert" className="text-caption text-destructive">
              {entry.error.message}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={submit} disabled={!complete || entry.answering}>
              提交回答
            </Button>
            <Button size="sm" variant="outline" onClick={cancel} disabled={entry.answering}>
              取消回答
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});
