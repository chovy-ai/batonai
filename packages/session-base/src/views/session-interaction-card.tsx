import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ApprovalCard, QuestionCard } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { ISessionBaseService, type TimelineEntry } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';

export interface SessionInteractionCardProps {
  readonly sessionKey: string;
  readonly entry: Extract<TimelineEntry, { kind: 'interaction' }>;
}

export const SessionInteractionCard = observer(function SessionInteractionCard({
  sessionKey,
  entry,
}: SessionInteractionCardProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const { interaction } = entry;

  const approvalLabels = useMemo(
    () => ({
      title: t('approvalTitle'),
      allowOnce: t('allowOnce'),
      allowSession: t('allowSession'),
      decline: t('decline'),
    }),
    [t],
  );

  const questionLabels = useMemo(
    () => ({
      title: t('questionTitle'),
      otherPlaceholder: t('otherPlaceholder'),
      secretPlaceholder: t('secretPlaceholder'),
      previous: t('stepPrevious'),
      next: t('stepNext'),
      submit: t('submitAnswers'),
      cancel: t('cancelQuestion'),
    }),
    [t],
  );

  const handleApprove = usePersistCallback((interactionId: string, scope: 'once' | 'session') => {
    void sessionBase.answer(sessionKey, interactionId, { status: 'approved', scope });
  });

  const handleDecline = usePersistCallback((interactionId: string) => {
    void sessionBase.answer(sessionKey, interactionId, { status: 'declined' });
  });

  const handleSubmitAnswers = usePersistCallback(
    (interactionId: string, answers: Record<string, string[]>) => {
      void sessionBase.answer(sessionKey, interactionId, { status: 'answered', answers });
    },
  );

  const handleCancelQuestion = usePersistCallback((interactionId: string) => {
    void sessionBase.answer(sessionKey, interactionId, { status: 'cancelled' });
  });

  if (interaction.kind === 'approval') {
    const req = interaction.request as {
      tool: string;
      command?: string;
      cwd?: string;
      paths?: string[];
      reason?: string;
      decisions?: readonly ('once' | 'session' | 'declined')[];
    };
    return (
      <ApprovalCard
        interactionId={interaction.interactionId}
        tool={req.tool}
        command={req.command}
        cwd={req.cwd}
        paths={req.paths}
        reason={req.reason}
        decisions={req.decisions}
        labels={approvalLabels}
        onApprove={handleApprove}
        onDecline={handleDecline}
      />
    );
  }

  const req = interaction.request as {
    questions: {
      id: string;
      header: string;
      text: string;
      options: { label: string; description: string }[];
      multiSelect: boolean;
      allowOther: boolean;
      secret: boolean;
    }[];
  };

  return (
    <QuestionCard
      interactionId={interaction.interactionId}
      questions={req.questions}
      labels={questionLabels}
      onSubmit={handleSubmitAnswers}
      onCancel={handleCancelQuestion}
    />
  );
});
