import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { RunStatus } from '../run-status/run-status';

export const ConversationPlanSteps = memo(function ConversationPlanSteps({
  steps,
}: {
  readonly steps: readonly {
    readonly content: string;
    readonly status: 'pending' | 'in_progress' | 'completed';
  }[];
}) {
  const t = useTranslator(uiMessages);
  if (!steps.length) {
    return <p className="pb-1 text-muted-foreground">{t('conversationPlanEmpty')}</p>;
  }
  return (
    <ul
      aria-label={t('conversationPlanSteps')}
      data-slot="conversation-plan-steps"
      className="grid min-w-0 gap-1 rounded-md bg-muted px-2.5 py-2"
    >
      {steps.map(({ content, status }, index) => (
        <li key={`${index}:${content}`} className="flex items-start gap-2 text-muted-foreground">
          <RunStatus status={status === 'in_progress' ? 'running' : status} />
          <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{content}</span>
        </li>
      ))}
    </ul>
  );
});
