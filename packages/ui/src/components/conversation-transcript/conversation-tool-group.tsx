import { Children, memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ListChecks } from '../../icons';
import { Collapsible } from '../collapsible/collapsible';

export interface ConversationToolGroupProps {
  label: string;
  icon?: ReactNode;
  detail?: ReactNode;
  summary?: ReactNode;
  anchorId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean, anchorId?: string) => void;
  children: ReactNode;
}

export const ConversationToolGroup = memo(function ConversationToolGroup({
  label,
  detail,
  summary,
  icon = <ListChecks />,
  anchorId,
  open,
  onOpenChange,
  children,
}: ConversationToolGroupProps) {
  const changeOpen = usePersistCallback((next: boolean) => onOpenChange?.(next, anchorId));
  return (
    <div
      data-slot="conversation-tool-group"
      className="[&_[data-slot=collapsible-title]]:max-w-[70%] [&_[data-slot=collapsible-subtitle]]:ml-0 [&_[data-slot=collapsible-summary]]:text-faint-foreground"
    >
      <Collapsible
        anchorId={anchorId ? `exploration:${anchorId}` : undefined}
        title={label}
        subtitle={
          detail && (
            <span className="inline-flex items-center gap-1.75">
              <span aria-hidden="true" className="text-label text-faint-foreground">
                ·
              </span>
              <span className="text-stream-action">{detail}</span>
            </span>
          )
        }
        summary={summary}
        icon={icon}
        appearance="log-entry"
        open={open}
        onOpenChange={changeOpen}
      >
        <ul aria-label={label} className="grid min-w-0 gap-1">
          {Children.map(children, (child) => child != null && <li className="min-w-0">{child}</li>)}
        </ul>
      </Collapsible>
    </div>
  );
});
