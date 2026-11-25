import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight } from '../../icons';
import { Button } from '../button/button';

export interface ConversationWorkToggleProps {
  label: string;
  open: boolean;
  controls?: string;
  /** Optional concise summary line shown underneath when collapsed. */
  summary?: string;
  /** Optional formatted timestamp shown at the trailing edge of the summary row. */
  timestamp?: string;
  /** Optional leading icon for the collapsed summary row. */
  icon?: ReactNode;
  onOpenChange: (open: boolean) => void;
}

export const ConversationWorkToggle = memo(function ConversationWorkToggle({
  label,
  open,
  controls,
  summary,
  timestamp,
  icon,
  onOpenChange,
}: ConversationWorkToggleProps) {
  const toggle = usePersistCallback(() => onOpenChange(!open));
  const showSummary = !open && (summary !== undefined || timestamp !== undefined);
  return (
    <div data-slot="conversation-work-toggle" className="grid min-w-0 gap-1">
      <div className="-ms-2 flex [&>button]:gap-1 [&>button]:px-2 [&>button]:text-caption [&>button]:font-normal [&>button]:text-muted-foreground">
        <Button
          size="xs"
          variant="ghost"
          aria-expanded={open}
          aria-controls={controls}
          onClick={toggle}
        >
          {label}
          <ChevronRight aria-hidden="true" className={open ? 'rotate-90' : undefined} />
        </Button>
      </div>
      {showSummary && (
        <div className="flex min-w-0 items-center gap-2 border-t border-divider pt-1 text-caption text-muted-foreground">
          {icon && (
            <span
              aria-hidden="true"
              className="flex shrink-0 text-muted-foreground [&>svg]:size-3.5"
            >
              {icon}
            </span>
          )}
          {summary && <span className="min-w-0 flex-1 truncate">{summary}</span>}
          {timestamp && (
            <span className="ms-auto shrink-0 font-mono text-micro text-muted-foreground tabular-nums">
              {timestamp}
            </span>
          )}
        </div>
      )}
    </div>
  );
});
