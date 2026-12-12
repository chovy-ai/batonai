import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Terminal } from '../../icons';
import { Button } from '../button/button';

export interface ConversationRunningTaskBarProps {
  readonly statusLabel: string;
  readonly title: string;
  readonly details?: string;
  readonly detailsLabel?: string;
  readonly hideDetailsLabel?: string;
  readonly stopLabel?: string;
  readonly stopping?: boolean;
  readonly onStop?: () => void;
}

/** Compact live bar for a continuously running terminal or background task with Details and Stop controls. */
export const ConversationRunningTaskBar = memo(function ConversationRunningTaskBar({
  statusLabel,
  title,
  details,
  detailsLabel,
  hideDetailsLabel,
  stopLabel,
  stopping = false,
  onStop,
}: ConversationRunningTaskBarProps) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const toggleDetails = usePersistCallback(() => setOpen((current) => !current));
  const resolvedDetailsLabel = open
    ? (hideDetailsLabel ?? t('collapse'))
    : (detailsLabel ?? t('viewDetails'));

  return (
    <div
      data-slot="conversation-running-task-bar"
      className="baton-conversation overflow-hidden rounded-(--baton-radius-panel-compact) bg-attachment ring-shadow-divider"
    >
      <div className="flex min-h-9 min-w-0 items-center gap-2 px-3 py-1.5 text-stream-action">
        <span
          role="status"
          className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground"
        >
          <Terminal size={14} aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">
            <span>{statusLabel}</span>
            <span aria-hidden="true"> · </span>
            <span className="text-subtle-foreground">{title}</span>
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-2.5">
          {details && (
            <Button size="inline" variant="plain" aria-expanded={open} onClick={toggleDetails}>
              <span className="text-stream-action font-medium text-foreground hover:text-accent-subtle">
                {resolvedDetailsLabel}
              </span>
            </Button>
          )}
          {onStop && stopLabel && (
            <Button
              size="inline"
              variant="plain"
              disabled={stopping}
              aria-busy={stopping || undefined}
              onClick={onStop}
            >
              <span className="text-stream-action font-medium text-foreground hover:text-destructive">
                {stopLabel}
              </span>
            </Button>
          )}
        </div>
      </div>
      {open && details && (
        <pre
          data-slot="conversation-running-task-details"
          className="baton-scrollbar max-h-48 overflow-auto bg-code px-3 py-2 font-mono text-caption leading-5 whitespace-pre-wrap break-words text-muted-foreground ring-shadow-divider-top"
        >
          {details}
        </pre>
      )}
    </div>
  );
});
