import { memo, type ReactNode } from 'react';
import { useDashedRing } from '../../hooks/use-dashed-ring';
import { cn } from '../../lib/cn';

export interface ConversationQueuedMessageProps {
  readonly text: string;
  readonly editing?: boolean;
  readonly readOnly?: boolean;
  readonly dragHandle?: ReactNode;
  readonly attachments?: ReactNode;
  readonly prefix?: ReactNode;
  readonly badge?: string;
  readonly footer?: ReactNode;
}

/** A queued message keeps its slot while the separate composer edits its contents. */
export const ConversationQueuedMessage = memo(function ConversationQueuedMessage({
  text,
  editing,
  readOnly,
  dragHandle,
  attachments,
  prefix,
  badge,
  footer,
}: ConversationQueuedMessageProps) {
  const ringRef = useDashedRing(readOnly ? 'wake' : editing ? 'editing' : 'queued');
  return (
    <article
      data-slot="conversation-queued-message"
      data-editing={editing || undefined}
      className="baton-conversation relative ml-auto grid w-108.5 max-w-[calc(100%_-_24px)] min-w-0 gap-0"
    >
      {!readOnly && dragHandle && (
        <span className="absolute right-full top-2.5 mr-1 flex size-5 items-center justify-center text-muted-foreground/72">
          {dragHandle}
        </span>
      )}
      <div
        ref={ringRef}
        className={cn(
          'ring-shadow-dashed relative grid min-w-0 gap-1.5 rounded-(--baton-radius-queue) px-3.5 py-2.5 text-stream-title/5 text-foreground',
          editing
            ? 'bg-(--baton-surface-queue-edit) pt-2.25 pb-1.25 text-foreground [--baton-queue-ring-width:var(--baton-queue-edit-ring-width)] [--baton-shadow-queue:var(--baton-shadow-queue-edit)]'
            : 'bg-(--baton-surface-queued)',
          readOnly &&
            'flex min-h-8.5 items-center gap-1.75 [--baton-shadow-queue:var(--baton-shadow-queue-wake)] [--baton-radius-queue:var(--baton-radius-queue-wake)] [--baton-queue-dash-length:var(--baton-queue-wake-dash-length)] [--baton-queue-dash-gap:var(--baton-queue-wake-dash-gap)] bg-sidebar pl-3 pr-2.5 py-1.75 text-caption/5 [&>p]:translate-y-[0.1px] text-muted-foreground',
        )}
      >
        {attachments}
        {prefix}
        <p className="min-w-0 -translate-y-[0.4px] whitespace-pre-wrap wrap-anywhere">{text}</p>
        {badge && (
          <span className="ml-auto flex h-5 shrink-0 items-center rounded-(--baton-radius-stream-chip) bg-(--baton-stream-chip-fill) px-1.75 font-mono text-stream-chip font-normal">
            <span className="translate-y-[0.6px]">{badge}</span>
          </span>
        )}
      </div>
      {!readOnly && footer && (
        <footer className="flex min-h-7 items-center justify-end gap-3 text-caption text-muted-foreground [&_button]:px-0 [&_time]:translate-y-px">
          {footer}
        </footer>
      )}
    </article>
  );
});
