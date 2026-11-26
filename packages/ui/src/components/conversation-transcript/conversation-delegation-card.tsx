import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { RunStatus, type RunStatusValue } from '../run-status/run-status';
import { TruncatedText } from '../truncated-text/truncated-text';

export interface ConversationDelegationCardProps {
  /** Task title shown on the card. */
  title: string;
  /** Provider display name, for example "Codex". */
  provider: string;
  status: RunStatusValue;
  /** Optional short summary line shown below the title. */
  summary?: string;
  /** Optional formatted timestamp shown beside the status. */
  timestamp?: string;
  /** Optional leading provider icon or avatar. */
  icon?: ReactNode;
  /** Opens the delegated conversation; without it the card is not interactive. */
  onOpen?: () => void;
}

const statusDotStyles: Record<RunStatusValue, string> = {
  queued: 'bg-muted-foreground',
  running: 'bg-info-foreground',
  pending: 'bg-warning-foreground',
  completed: 'bg-success-foreground',
  failed: 'bg-destructive',
  interrupted: 'bg-muted-foreground',
};

/** A task the agent handed to another conversation, shown as its own row in the transcript. */
export const ConversationDelegationCard = memo(function ConversationDelegationCard({
  title,
  provider,
  status,
  summary,
  timestamp,
  icon,
  onOpen,
}: ConversationDelegationCardProps) {
  const t = useTranslator(uiMessages);
  const body: ReactNode = (
    <span className="flex min-w-0 items-center gap-2">
      {icon && (
        <span
          aria-hidden="true"
          className="relative flex size-5.5 shrink-0 items-center justify-center text-foreground"
        >
          {icon}
          <span
            className={cn(
              'absolute -end-0.5 -bottom-0.5 size-1.5 rounded-full ring-2 ring-background',
              statusDotStyles[status],
            )}
          />
        </span>
      )}
      <span className="grid min-w-0 flex-1">
        <span className="min-w-0 truncate text-caption font-medium text-foreground">
          <TruncatedText
            text={title}
            fallback={t('conversationUntitledSubtask')}
            focusable={false}
          />
        </span>
        {summary && <span className="truncate text-micro text-muted-foreground">{summary}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <RunStatus
          status={status}
          hideIcon={Boolean(icon)}
          label={status === 'pending' ? t('conversationAwaitingConfirm') : undefined}
        />
        {timestamp && (
          <span className="font-mono text-micro text-muted-foreground tabular-nums">
            {timestamp}
          </span>
        )}
        {onOpen && (
          <ChevronRight
            size={12}
            aria-hidden="true"
            className="shrink-0 text-muted-foreground motion-safe:transition-colors group-hover/delegation:text-foreground"
          />
        )}
      </span>
    </span>
  );
  const className =
    'group/delegation block w-full min-w-0 rounded-lg border border-transparent px-2 py-1.5 text-start motion-safe:transition-colors';
  return onOpen ? (
    <button
      type="button"
      data-slot="conversation-delegation-card"
      data-provider={provider}
      aria-label={t('conversationOpenSubtask', { title })}
      className={cn(className, 'hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring')}
      onClick={onOpen}
    >
      {body}
    </button>
  ) : (
    <article
      data-slot="conversation-delegation-card"
      data-provider={provider}
      aria-label={t('conversationSubtaskLabel', { title })}
      className={className}
    >
      {body}
    </article>
  );
});
