import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Card, CardContent, CardHeader, CodeBlock } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationQuestions } from './conversation-questions';

interface ConversationInteractionProps {
  readonly conversationId: string;
  readonly interactionId: string;
}

export const ConversationInteraction = observer(function ConversationInteraction({
  conversationId,
  interactionId,
}: ConversationInteractionProps) {
  const service = useService(IAgentConversationService);
  const entry = service.conversation(conversationId)?.interactions.get(interactionId);
  const approve = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'approved', scope: 'once' }),
  );
  const decline = usePersistCallback(() =>
    service.answer(conversationId, interactionId, { status: 'declined' }),
  );
  if (entry?.interaction.status !== 'pending') {
    return null;
  }
  const { request } = entry.interaction;
  if ('questions' in request) {
    return <ConversationQuestions conversationId={conversationId} interactionId={interactionId} />;
  }
  return (
    <Card className="gap-2 py-2">
      <CardHeader className="px-3">
        <h3 className="text-label font-medium">智能体请求授权</h3>
      </CardHeader>
      <CardContent className="baton-scrollbar max-h-28 overflow-auto px-3">
        <div className="grid min-w-0 gap-2">
          {(request.reason || request.tool) && (
            <p className="wrap-anywhere text-label">{request.reason || request.tool}</p>
          )}
          {request.command && <CodeBlock code={request.command} title="请求执行的命令" />}
          {request.paths.length > 0 && (
            <ul className="text-caption">
              {request.paths.map((path) => (
                <li key={path} className="wrap-anywhere">
                  {path}
                </li>
              ))}
            </ul>
          )}
          {entry.error && (
            <p role="alert" className="text-caption text-destructive">
              {entry.error.message}
            </p>
          )}
        </div>
      </CardContent>
      <div className="flex flex-wrap gap-2 px-3">
        <Button size="xs" onClick={approve} disabled={entry.answering}>
          允许一次
        </Button>
        <Button size="xs" variant="outline" onClick={decline} disabled={entry.answering}>
          拒绝
        </Button>
      </div>
    </Card>
  );
});
