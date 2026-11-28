import { type CSSProperties, memo, type ReactNode, useMemo } from 'react';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Button } from '../button/button';

export const ConversationOrigin = memo(function ConversationOrigin({
  icon,
  label,
  title,
  onOpen,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly title: string;
  readonly onOpen?: () => void;
}) {
  const widths = useMemo(() => {
    const lead = streamTextAdvance(label, 12, 500);
    const hoveredLead = streamTextAdvance(label, 12, 600);
    const tail = streamTextAdvance(title, 12);
    const dot = streamTextAdvance('·', 12);
    return {
      '--origin-width': `${Math.round(14 + 18 + lead + dot + tail + 20)}px`,
      '--origin-hover-width': `${Math.round(14 + 18 + hoveredLead + dot + tail + 28)}px`,
      '--origin-lead-width': `${lead}px`,
      '--origin-hover-lead-width': `${hoveredLead}px`,
      '--origin-dot-width': `${dot}px`,
    } as CSSProperties;
  }, [label, title]);
  return (
    <div
      data-slot="conversation-origin"
      style={widths}
      className="baton-conversation conversation-origin-layout min-h-7 min-w-0 items-center text-caption/4 text-muted-foreground"
    >
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
      <span className="group/origin-action min-w-0 [&>button]:w-full [&>button]:max-w-full [&>button]:justify-start [&>button]:h-7 [&>button]:min-w-0 [&>button]:gap-1.5 [&>button]:px-2.5 [&>button]:rounded-full [&>button]:text-caption [&>button]:hover:px-3.5 [&>button]:hover:bg-sidebar [&>button]:hover:ring-shadow-control [&_svg]:size-3.5 [&_svg]:text-muted-foreground">
        {onOpen ? (
          <Button variant="ghost" size="xs" onClick={onOpen}>
            {icon}
            <span className="shrink-0 w-(--origin-lead-width) group-hover/origin-action:w-(--origin-hover-lead-width) -translate-y-[1.4px] font-medium text-subtle-foreground group-hover/origin-action:font-semibold group-hover/origin-action:text-foreground">
              {label}
            </span>
            <span
              aria-hidden="true"
              className="shrink-0 w-(--origin-dot-width) -translate-y-[0.4px] font-normal text-faint-foreground"
            >
              ·
            </span>
            <span className="-me-px -translate-y-[0.4px] truncate font-normal text-muted-foreground group-hover/origin-action:text-subtle-foreground">
              {title}
            </span>
          </Button>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 px-2.5">
            {icon}
            <span>{label}</span>
            <span aria-hidden="true">·</span>
            <span className="-translate-y-[0.4px] truncate font-normal text-muted-foreground">
              {title}
            </span>
          </span>
        )}
      </span>
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
    </div>
  );
});
