import { type MouseEvent, memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight } from '../../icons';
import { Button } from '../button/button';

export interface ConversationWorkToggleProps {
  label: string;
  open: boolean;
  controls?: string;
  anchorId?: string;
  /** Optional concise summary line shown underneath when collapsed. */
  summary?: ReactNode;
  /** Optional formatted timestamp shown at the trailing edge of the summary row. */
  timestamp?: string;
  /** Optional leading icon for the collapsed summary row. */
  icon?: ReactNode;
  onOpenChange: (open: boolean, trigger: HTMLButtonElement) => void;
}

export const ConversationWorkToggle = memo(function ConversationWorkToggle({
  label,
  open,
  controls,
  anchorId,
  summary,
  icon,
  onOpenChange,
}: ConversationWorkToggleProps) {
  const toggle = usePersistCallback((event: MouseEvent<HTMLButtonElement>) =>
    onOpenChange(!open, event.currentTarget),
  );
  return (
    <div
      data-slot="conversation-work-toggle"
      className="baton-conversation min-w-0 [&>button]:-ms-2 [&>button]:h-6 [&>button]:max-w-full [&>button]:justify-start [&>button]:gap-1.5 [&>button]:px-2 [&>button]:text-caption/4 [&>button]:font-normal [&>button]:text-muted-foreground"
    >
      <Button
        size="xs"
        variant="ghost"
        aria-expanded={open}
        aria-controls={controls}
        data-conversation-anchor={anchorId}
        onClick={toggle}
      >
        {icon && (
          <span aria-hidden="true" className="flex shrink-0 [&_svg]:size-3.5">
            {icon}
          </span>
        )}
        <span className="shrink-0 text-muted-foreground">{label}</span>
        {!open && summary && <span className="truncate">· {summary}</span>}
        <ChevronRight
          aria-hidden="true"
          className={`size-3 shrink-0 motion-safe:transition-transform motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel ${open ? 'rotate-90' : ''}`}
        />
      </Button>
      <div
        aria-hidden="true"
        data-slot="conversation-work-divider"
        className="mt-1.5 mb-0.5 h-0 w-full ring-shadow-stream-rule"
      />
    </div>
  );
});
