import { Children, type CSSProperties, memo, type ReactNode } from 'react';
import { ListChecks } from '../../icons';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Collapsible } from '../collapsible/collapsible';

export interface ConversationToolGroupProps {
  label: string;
  icon?: ReactNode;
  detail?: ReactNode;
  summary?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export const ConversationToolGroup = memo(function ConversationToolGroup({
  label,
  detail,
  summary,
  icon = <ListChecks />,
  open,
  onOpenChange,
  children,
}: ConversationToolGroupProps) {
  return (
    <div
      data-slot="conversation-tool-group"
      style={{ '--group-title-width': `${streamTextAdvance(label)}px` } as CSSProperties}
      className="[&_[data-slot=collapsible-title]]:w-(--group-title-width) [&_[data-slot=collapsible-subtitle]]:ml-0 [&_[data-slot=collapsible-summary]]:text-faint-foreground"
    >
      <Collapsible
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
        onOpenChange={onOpenChange}
      >
        <ul aria-label={label} className="grid min-w-0 gap-1">
          {Children.map(children, (child) => child != null && <li className="min-w-0">{child}</li>)}
        </ul>
      </Collapsible>
    </div>
  );
});
