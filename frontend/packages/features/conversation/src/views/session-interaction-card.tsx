import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ApprovalCard, QuestionCard, ResolvedInteractionRow } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IConversationService, type TimelineEntry } from '../conversation';
import { sessionBaseMessages } from './session-base-i18n';
import {
  buildInteractionLabels,
  type SessionApprovalRequest,
  type SessionQuestionRequest,
  summarizeResolvedInteraction,
} from './session-entry-helpers';

export interface SessionInteractionCardProps {
  readonly sessionKey: string;
  readonly entry: Extract<TimelineEntry, { kind: 'interaction' }>;
  readonly presentation?: 'card' | 'inline' | 'composer';
}

const RESOLVED_STATUS_KEY = {
  approved: 'resolvedApproved',
  declined: 'resolvedDeclined',
  answered: 'resolvedAnswered',
  cancelled: 'resolvedCancelled',
} as const;

export const SessionInteractionCard = observer(function SessionInteractionCard({
  sessionKey,
  entry,
  presentation = 'card',
}: SessionInteractionCardProps) {
  const sessionBase = useService(IConversationService).sessions;
  const t = useTranslator(sessionBaseMessages);
  const [isResponding, setIsResponding] = useState(false);
  const { interaction } = entry;

  const { approval: approvalLabels, question: questionLabels } = useMemo(
    () => buildInteractionLabels(t as unknown as (key: never) => string),
    [t],
  );

  const runAnswer = usePersistCallback(
    async (
      interactionId: string,
      answer: Parameters<IConversationService['sessions']['answer']>[2],
    ) => {
      setIsResponding(true);
      try {
        await sessionBase.answer(sessionKey, interactionId, answer);
      } finally {
        setIsResponding(false);
      }
    },
  );
  const handleApprove = usePersistCallback(
    (id: string, scope: 'once' | 'session') => void runAnswer(id, { status: 'approved', scope }),
  );
  const handleDecline = usePersistCallback(
    (id: string) => void runAnswer(id, { status: 'declined' }),
  );
  const handleSubmitAnswers = usePersistCallback(
    (id: string, answers: Record<string, string[]>) =>
      void runAnswer(id, { status: 'answered', answers }),
  );
  const handleCancelQuestion = usePersistCallback(
    (id: string) => void runAnswer(id, { status: 'cancelled' }),
  );

  if (interaction.status !== 'pending') {
    const info = summarizeResolvedInteraction(interaction);
    return (
      <ResolvedInteractionRow
        kind={interaction.kind}
        status={interaction.status}
        summary={info.summary}
        statusLabel={t(RESOLVED_STATUS_KEY[interaction.status])}
        preview={info.preview}
        command={info.command}
        qaEntries={info.qaList}
      />
    );
  }

  if (interaction.kind === 'approval') {
    const req = interaction.request as SessionApprovalRequest;
    return (
      <ApprovalCard
        interactionId={interaction.interactionId}
        tool={req.tool}
        command={req.command}
        cwd={req.cwd}
        paths={req.paths}
        reason={req.reason}
        input={req.input}
        decisions={req.decisions}
        isResponding={isResponding}
        detached={interaction.detached}
        presentation={presentation}
        labels={approvalLabels}
        onApprove={handleApprove}
        onDecline={handleDecline}
      />
    );
  }

  const req = interaction.request as SessionQuestionRequest;
  return (
    <QuestionCard
      interactionId={interaction.interactionId}
      questions={req.questions}
      labels={questionLabels}
      isResponding={isResponding}
      presentation={presentation === 'composer' ? 'composer' : 'card'}
      onSubmit={handleSubmitAnswers}
      onCancel={handleCancelQuestion}
    />
  );
});
