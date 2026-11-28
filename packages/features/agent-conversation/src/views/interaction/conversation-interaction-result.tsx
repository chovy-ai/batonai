import { useService } from '@batonai/bedrock/di/react';
import { formatQuestionChoice, useTranslator } from '@batonai/ui';
import { Check, CircleDashed, CircleX, ShieldCheck } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

function resolvedTime(value: string | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(
    new Date(value),
  );
}

export const ConversationInteractionResult = observer(function ConversationInteractionResult({
  conversationId,
  interactionId,
}: {
  readonly conversationId: string;
  readonly interactionId: string;
}) {
  const t = useTranslator(conversationMessages);
  const entry = useService(IAgentConversationService)
    .conversation(conversationId)
    ?.interactions.get(interactionId);
  if (!entry) {
    return null;
  }
  const { request, status, answer } = entry.interaction;
  const label =
    status === 'approved'
      ? t(answer?.scope === 'session' ? 'approvalSession' : 'approvalApproved')
      : status === 'answered'
        ? t('interactionAnswered')
        : t(status === 'declined' ? 'toolDeclined' : 'toolCancelled');
  const detail =
    'command' in request
      ? `$ ${request.command}`
      : request.questions
          .filter((question) => !question.secret)
          .flatMap((question) =>
            (answer?.answers?.[question.id] ?? []).map((value) =>
              question.options.some((option) => option.label === value)
                ? formatQuestionChoice(value).label
                : value,
            ),
          )
          .join(' · ');
  const resolved = entry.interaction.resolvedAt;
  const timestamp = resolvedTime(resolved);
  return (
    <div
      data-slot="conversation-interaction-result"
      className="baton-conversation flex min-h-6 min-w-0 items-center gap-1.75 px-1 text-stream-action [&>span]:stream-result-baseline text-muted-foreground"
    >
      {status === 'approved' ? (
        <ShieldCheck size={14} aria-hidden="true" className="shrink-0 text-success-foreground" />
      ) : status === 'answered' ? (
        <Check size={14} aria-hidden="true" className="shrink-0 text-success-foreground" />
      ) : status === 'declined' ? (
        <CircleX size={14} aria-hidden="true" className="shrink-0 text-warning-foreground" />
      ) : (
        <CircleDashed size={14} aria-hidden="true" className="shrink-0" />
      )}
      <span
        data-status={status}
        className="shrink-0 stream-segment-width font-medium text-subtle-foreground data-[status=answered]:stream-answer-label"
      >
        {label}
      </span>
      {detail && (
        <>
          <span className="stream-segment-width text-faint-foreground">·</span>
          <span
            className={`truncate ${'command' in request ? 'font-mono text-caption' : 'text-stream-action'}`}
          >
            {'command' in request ? detail : `"${detail}"`}
          </span>
        </>
      )}
      {timestamp && (
        <time
          dateTime={resolved}
          className="ms-auto shrink-0 stream-timestamp-baseline font-mono text-caption text-faint-foreground"
        >
          {timestamp}
        </time>
      )}
    </div>
  );
});
