import { type CSSProperties, memo } from 'react';
import { cn } from '../../lib/cn';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Button } from '../button/button';

export const ConversationQuestionActions = memo(function ConversationQuestionActions({
  confirmLabel,
  skipLabel,
  previousLabel,
  tall = false,
  busy = false,
  disabled = false,
  confirmDisabled = false,
  onConfirm,
  onSkip,
  onPrevious,
}: {
  confirmLabel: string;
  skipLabel: string;
  previousLabel?: string;
  tall?: boolean;
  busy?: boolean;
  disabled?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onSkip: () => void;
  onPrevious?: () => void;
}) {
  const confirmWidth = Math.round(
    streamTextAdvance(`${confirmLabel} ↵`, 12.5, 600) + (tall ? 26 : 24),
  );
  const skipWidth = streamTextAdvance(skipLabel, 12.5, 500);
  return (
    <div
      data-slot="conversation-question-actions"
      style={
        {
          '--question-confirm-width': `${confirmWidth}px`,
          '--question-skip-width': `${skipWidth}px`,
        } as CSSProperties
      }
      className={cn(
        'baton-conversation flex shrink-0 flex-wrap items-center justify-end gap-3.5 [&>button]:text-stream-action [&>button:not(:last-child)]:px-0 [&>button:last-child]:w-(--question-confirm-width) [&>button:last-child]:justify-start',
        tall
          ? '[&>button]:h-7.5 [&>button:last-child]:px-3.25'
          : '[&>button]:h-6.5 [&>button:last-child]:px-3',
      )}
    >
      {onPrevious && previousLabel && (
        <Button size="xs" variant="ghost" onClick={onPrevious} disabled={busy || disabled}>
          {previousLabel}
        </Button>
      )}
      <span className="[&>button]:w-(--question-skip-width) [&>button]:justify-start [&>button]:px-0 [&>button]:text-stream-action">
        <Button size="xs" variant="ghost" onClick={onSkip} disabled={busy || disabled}>
          <span className="-translate-y-[0.2px] text-muted-foreground">{skipLabel}</span>
        </Button>
      </span>
      <Button
        size="xs"
        variant="default"
        onClick={onConfirm}
        aria-busy={busy || undefined}
        disabled={busy || disabled || confirmDisabled}
      >
        <span className="question-prompt-baseline font-semibold">
          {confirmLabel} <span aria-hidden="true">↵</span>
        </span>
      </Button>
    </div>
  );
});
