import { useService } from '@batonai/bedrock/di/react';
import { formatQuestionChoice, useTranslator } from '@batonai/ui';
import { Check, CircleDashed, CircleX, ShieldCheck } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import {
  type IInteractionModel,
  ISessionBaseService,
} from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

type Interaction = IInteractionModel['interaction'];

function interactionDetail(request: Interaction['request'], answer: Interaction['answer']) {
  return 'command' in request
    ? request.command
      ? `$ ${request.command}`
      : request.reason || request.tool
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
}

function resolvedTime(value: string | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(
    new Date(value),
  );
}

const resultIcons = {
  pending: CircleDashed,
  approved: ShieldCheck,
  answered: Check,
  declined: CircleX,
  cancelled: CircleDashed,
};

function resultLabel(
  status: Interaction['status'],
  answer: Interaction['answer'],
  t: typeof conversationMessages.t,
) {
  switch (status) {
    case 'approved':
      return t(answer?.scope === 'session' ? 'approvalSession' : 'approvalApproved');
    case 'answered':
      return t('interactionAnswered');
    case 'declined':
      return t('toolDeclined');
    case 'cancelled':
      return t(answer ? 'toolCancelled' : 'interactionExpired');
    case 'pending':
      return t('interactionUnavailable');
  }
}

export const ConversationInteractionResult = observer(function ConversationInteractionResult({
  sessionKey,
  interactionId,
}: {
  readonly sessionKey: string;
  readonly interactionId: string;
}) {
  const t = useTranslator(conversationMessages);
  const entry = useService(ISessionBaseService)
    .session(sessionKey)
    ?.interactions.get(interactionId);
  if (!entry) {
    return null;
  }
  const { request, status, answer } = entry.interaction;
  const label = resultLabel(status, answer, t);
  const Icon = resultIcons[status];
  const detail = interactionDetail(request, answer);
  const resolved = entry.interaction.resolvedAt;
  const timestamp = resolvedTime(resolved);
  return (
    <div
      data-slot="conversation-interaction-result"
      className="baton-conversation flex min-h-6 min-w-0 items-center gap-1.75 px-1 text-stream-action [&>span]:stream-result-baseline text-muted-foreground"
    >
      <Icon
        size={14}
        aria-hidden="true"
        data-status={status}
        className="shrink-0 data-[status=approved]:text-success-foreground data-[status=answered]:text-success-foreground data-[status=declined]:text-warning-foreground"
      />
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
