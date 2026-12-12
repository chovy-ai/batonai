import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ApprovalCard,
  Badge,
  Button,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  QuestionCard,
} from '@batonai/ui/components';
import { ChevronRight, MessageCircle, ShieldCheck, ShieldOff } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { ISessionBaseService, type TimelineEntry } from '../session-base/session-base.interface';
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

function renderResolvedIcon(kind: 'approval' | 'question', isPositive: boolean) {
  if (kind === 'question') {
    return <MessageCircle className="size-3.5 shrink-0 text-icon-muted" aria-hidden />;
  }
  return isPositive ? (
    <ShieldCheck className="size-3.5 shrink-0 text-success" aria-hidden />
  ) : (
    <ShieldOff className="size-3.5 shrink-0 text-tool-error-icon/60" aria-hidden />
  );
}

function renderResolvedRow(
  interaction: Extract<TimelineEntry, { kind: 'interaction' }>['interaction'],
  statusLabel: string,
  open: boolean,
  onOpenChange: (open: boolean) => void,
) {
  const info = summarizeResolvedInteraction(interaction);
  const isPositive = interaction.status === 'approved' || interaction.status === 'answered';
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <CollapsibleTrigger
        render={
          <Button
            variant="ghost"
            size="xs"
            className="h-6 w-full justify-start gap-1.5 px-1 text-left text-xs font-normal text-secondary-label"
          />
        }
      >
        {renderResolvedIcon(interaction.kind, isPositive)}
        <span className="truncate font-medium">{info.summary}</span>
        {info.preview ? (
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{`· ${info.preview}`}</span>
        ) : (
          <span className="flex-1" />
        )}
        <Badge variant="outline" size="sm" className="shrink-0 text-2xs">
          {statusLabel}
        </Badge>
        <ChevronRight
          aria-hidden
          className={`size-3.5 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className="ms-7 mt-1 mb-1.5 flex flex-col gap-1.5 rounded-lg border border-border/60 bg-secondary/40 px-3 py-2 text-xs select-text dark:bg-input/20">
          {info.command ? (
            <pre className="overflow-x-auto font-mono text-2xs text-foreground">
              <code>{info.command}</code>
            </pre>
          ) : null}
          {info.qaList.map((qa, idx) => (
            <div key={`${idx}:${qa.question}`} className="flex flex-col gap-0.5">
              <div className="text-2xs font-medium text-muted-foreground">
                {qa.header ? `${qa.header} · ${qa.question}` : qa.question}
              </div>
              <div className="text-xs text-foreground">
                {qa.answers.length > 0 ? qa.answers.join(', ') : '—'}
              </div>
            </div>
          ))}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}

export const SessionInteractionCard = observer(function SessionInteractionCard({
  sessionKey,
  entry,
  presentation = 'card',
}: SessionInteractionCardProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const [isResponding, setIsResponding] = useState(false);
  const [resolvedOpen, setResolvedOpen] = useState(false);
  const { interaction } = entry;

  const { approval: approvalLabels, question: questionLabels } = useMemo(
    () => buildInteractionLabels(t as unknown as (key: never) => string),
    [t],
  );

  const runAnswer = usePersistCallback(
    async (interactionId: string, answer: Parameters<ISessionBaseService['answer']>[2]) => {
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
    return renderResolvedRow(
      interaction,
      t(RESOLVED_STATUS_KEY[interaction.status]),
      resolvedOpen,
      setResolvedOpen,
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
