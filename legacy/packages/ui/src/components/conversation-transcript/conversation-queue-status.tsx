import { memo } from 'react';
import { TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Button } from '../button/button';

export interface ConversationQueueStatusProps {
  readonly kind: 'paused' | 'editing';
  readonly title: string;
  readonly description?: string;
  readonly actionLabel: string;
  readonly onAction: () => void;
  readonly disabled?: boolean;
  readonly cancelLabel?: string;
  readonly onCancel?: () => void;
}

/** Queue state remains adjacent to its original stream slots while the composer is edited. */
export const ConversationQueueStatus = memo(function ConversationQueueStatus({
  kind,
  title,
  description,
  actionLabel,
  onAction,
  disabled,
  cancelLabel,
  onCancel,
}: ConversationQueueStatusProps) {
  const editing = kind === 'editing';
  return (
    <div
      data-slot="conversation-queue-status"
      data-kind={kind}
      className={cn(
        'baton-conversation flex min-w-0 items-center gap-2 ps-3 pe-2.5',
        editing
          ? 'min-h-10 rounded-(--baton-radius-compact-message) bg-composer ring-shadow-control'
          : 'min-h-9 rounded-lg bg-warning ring-shadow-warning',
      )}
    >
      <div role="status" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.75">
        {!editing && (
          <TriangleAlert size={14} aria-hidden="true" className="text-warning-foreground" />
        )}
        <span
          style={editing ? undefined : { width: streamTextAdvance(title, 12.5, 600) }}
          className={cn(
            'shrink-0 whitespace-nowrap font-semibold',
            editing ? '[&>span]:question-key-baseline' : 'translate-y-[0.3px]',
            editing
              ? 'flex h-5.25 min-w-20.25 items-center rounded-(--baton-radius-project-compact) bg-accent-surface px-1.75 font-mono text-stream-chip text-info-foreground'
              : 'text-stream-action text-warning-foreground',
          )}
        >
          <span>{title}</span>
        </span>
        {!editing && description && (
          <span
            className="w-[calc-size(max-content,round(nearest,size,0.5px))] translate-y-[0.3px] text-stream-action text-faint-foreground"
            aria-hidden="true"
          >
            ·
          </span>
        )}
        {description && (
          <span className="min-w-0 text-caption text-muted-foreground">{description}</span>
        )}
      </div>
      <div
        className={cn(
          'flex shrink-0 items-center gap-2.5 [&>button]:h-6 [&>button]:px-2.5 [&>button]:text-caption [&>button]:font-semibold',
          !editing && '[&>button]:w-16.5 [&>button]:justify-start',
          editing &&
            '[&>button:last-child]:h-6.25 [&>button:last-child]:w-15.75 [&>button:last-child]:justify-start [&>button:last-child]:rounded-full [&>button:last-child]:px-2.75 [&>button:first-child:not(:last-child)]:px-0 [&>button:first-child:not(:last-child)]:font-normal',
        )}
      >
        {onCancel && (
          <Button size="inline" variant="ghost" disabled={disabled} onClick={onCancel}>
            <span className="-translate-y-[0.4px] text-muted-foreground">{cancelLabel}</span>
          </Button>
        )}
        <Button
          size="xs"
          variant={editing ? 'default' : 'outline'}
          disabled={disabled}
          onClick={onAction}
        >
          <span className="-translate-y-[1.4px]">{actionLabel}</span>
        </Button>
      </div>
    </div>
  );
});
