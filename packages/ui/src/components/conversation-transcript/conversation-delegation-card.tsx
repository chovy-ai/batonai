import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { RunStatus, type RunStatusValue } from '../run-status/run-status';
import { TruncatedText } from '../truncated-text/truncated-text';

export interface ConversationDelegationCardProps {
  /** Task title shown on the card. */
  title: string;
  /** Provider display name, for example "Codex". */
  provider: string;
  status: RunStatusValue;
  /** Opens the delegated conversation; without it the card is not interactive. */
  onOpen?: () => void;
}

/** A task the agent handed to another conversation, shown as its own row in the transcript. */
export const ConversationDelegationCard = memo(function ConversationDelegationCard({
  title,
  provider,
  status,
  onOpen,
}: ConversationDelegationCardProps) {
  const body: ReactNode = (
    <>
      <span className="text-caption text-muted-foreground">子任务 · {provider}</span>
      <span className="flex min-w-0 items-center gap-3">
        <span className="min-w-0 flex-1 text-label">
          <TruncatedText text={title} fallback="未命名子任务" focusable={false} />
        </span>
        <RunStatus status={status} label={status === 'pending' ? '等你确认' : undefined} />
      </span>
    </>
  );
  const className =
    'grid w-full min-w-0 gap-1 rounded-lg border border-border px-3 py-2 text-start';
  return onOpen ? (
    <button
      type="button"
      data-slot="conversation-delegation-card"
      aria-label={`打开子任务「${title}」`}
      className={cn(className, 'hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring')}
      onClick={onOpen}
    >
      {body}
    </button>
  ) : (
    <article
      data-slot="conversation-delegation-card"
      aria-label={`子任务「${title}」`}
      className={className}
    >
      {body}
    </article>
  );
});
