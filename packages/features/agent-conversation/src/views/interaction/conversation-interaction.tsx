import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, CodeBlock } from '@batonai/ui/components';
import { ShieldWarning } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationQuestions } from './conversation-questions';

interface ConversationInteractionProps {
  readonly conversationId: string;
  readonly interactionId: string;
}

export const ConversationInteraction = observer(function ConversationInteraction({
  conversationId,
  interactionId,
}: ConversationInteractionProps) {
  const t = useTranslator(conversationMessages);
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
  const hasMultilineCommand = Boolean(request.command?.includes('\n'));
  const inlineDetail =
    !hasMultilineCommand && request.command
      ? request.command
      : !request.command && request.paths.length === 1
        ? request.paths[0]
        : undefined;
  const summaryText = request.reason || request.tool || t('agentRequestsApproval');
  return (
    <div data-slot="conversation-approval-bar" className="grid min-w-0 gap-1">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.25">
          <ShieldWarning
            size={11}
            aria-hidden="true"
            className="shrink-0 text-warning-foreground"
          />
          <span className="min-w-5.5 -translate-y-0.125 truncate text-interaction font-medium text-warning-foreground">
            {summaryText}
          </span>
          {inlineDetail && (
            <code className="ml-px min-w-0 -translate-y-0.125 truncate font-mono text-interaction text-foreground">
              {inlineDetail}
            </code>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 [&>button]:h-5 [&>button]:justify-end [&>button]:px-1.5 [&>button]:text-interaction [&>button:first-child]:min-w-17 [&>button:last-child]:min-w-6.5 [&>button:last-child]:px-0 [&>button>span]:-translate-y-0.125">
          <Button size="xs" variant="ghost" onClick={approve} disabled={entry.answering}>
            <span className="font-semibold text-foreground">{t('approveOnce')}</span>
          </Button>
          <Button size="xs" variant="ghost" onClick={decline} disabled={entry.answering}>
            <span className="font-normal text-muted-foreground">{t('decline')}</span>
          </Button>
        </div>
      </div>
      {request.command && hasMultilineCommand && (
        <div className="baton-scrollbar max-h-28 overflow-auto">
          <CodeBlock code={request.command} title={t('requestedCommand')} />
        </div>
      )}
      {(request.paths.length > 1 || (request.command && request.paths.length > 0)) && (
        <ul className="flex flex-wrap gap-x-3 gap-y-0.5 ps-6 font-mono text-caption text-muted-foreground">
          {request.paths.map((path) => (
            <li key={path} className="wrap-anywhere">
              {path}
            </li>
          ))}
        </ul>
      )}
      {entry.error && (
        <p role="alert" className="ps-6 text-caption text-destructive">
          {entry.error.message}
        </p>
      )}
    </div>
  );
});
