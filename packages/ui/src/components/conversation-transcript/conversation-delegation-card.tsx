import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { RunStatus, type RunStatusValue } from '../run-status/run-status';
import { runStatusConfig } from '../run-status/run-status-config';
import { TruncatedText } from '../truncated-text/truncated-text';

export interface ConversationDelegationCardProps {
  /** Task title shown on the card. */
  title: string;
  compact?: boolean;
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
  compact = false,
  provider,
  status,
  summary,
  timestamp,
  icon,
  onOpen,
}: ConversationDelegationCardProps) {
  const t = useTranslator(uiMessages);
  const body: ReactNode = (
    <span className="flex min-w-0 items-center gap-2.5">
      {icon && (
        <span
          aria-hidden="true"
          className="relative flex size-4 shrink-0 [&>svg]:size-4 items-center justify-center text-foreground [&_[data-icon=antigravity-logo]]:text-link"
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
      <span className={cn('grid min-w-0 flex-1', compact && 'flex items-center gap-1.5')}>
        <span
          className={cn(
            'min-w-0 truncate text-caption/4 font-semibold text-foreground',
            compact && 'font-medium',
          )}
        >
          <TruncatedText
            text={title}
            fallback={t('conversationUntitledSubtask')}
            focusable={false}
          />
        </span>
        {summary && compact && (
          <span aria-hidden="true" className="text-stream-detail text-faint-foreground">
            ·
          </span>
        )}
        {summary && (
          <span
            className={cn(
              'truncate text-micro/4 text-muted-foreground',
              compact && 'text-stream-detail',
            )}
          >
            {summary}
          </span>
        )}
      </span>
      <span
        className={cn(
          'flex shrink-0 items-center gap-1 font-mono [&_[data-slot=run-status]]:text-micro',
          runStatusConfig[status].color,
        )}
      >
        <RunStatus
          status={status}
          hideIcon={Boolean(icon)}
          label={
            status === 'pending'
              ? t('conversationAwaitingConfirm')
              : status === 'completed'
                ? t('done')
                : undefined
          }
        />
        {timestamp && <span className="font-mono text-micro tabular-nums">· {timestamp}</span>}
        {onOpen && (
          <ChevronRight
            size={11.5}
            aria-hidden="true"
            className="shrink-0 text-muted-foreground motion-safe:transition-colors group-hover/delegation:text-foreground"
          />
        )}
      </span>
    </span>
  );
  const className = cn(
    'baton-conversation group/delegation block min-h-12 w-full min-w-0 rounded-(--baton-radius-delegation) ps-3 pe-2 py-2 text-start motion-safe:transition-colors',
    compact && 'min-h-6 px-0 py-0',
  );
  return onOpen ? (
    <button
      type="button"
      data-slot="conversation-delegation-card"
      data-provider={provider}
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
