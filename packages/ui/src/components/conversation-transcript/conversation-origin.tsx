import { memo, type ReactNode } from 'react';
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
  return (
    <div
      data-slot="conversation-origin"
      className="baton-conversation flex min-h-6 min-w-0 items-center gap-2.5 text-[11.5px]/4 text-muted-foreground"
    >
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
      <span className="min-w-0 [&>button]:h-6 [&>button]:min-w-0 [&>button]:gap-1.5 [&>button]:px-2 [&>button]:text-[11.5px] [&_svg]:size-3">
        {onOpen ? (
          <Button variant="ghost" size="xs" onClick={onOpen}>
            {icon}
            <span className="shrink-0 text-muted-foreground">{label}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-normal text-muted-foreground">{title}</span>
          </Button>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5">
            {icon}
            <span>{label}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-normal text-muted-foreground">{title}</span>
          </span>
        )}
      </span>
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
    </div>
  );
});
