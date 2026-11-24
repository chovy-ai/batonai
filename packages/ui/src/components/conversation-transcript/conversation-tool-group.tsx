import { Children, memo, type ReactNode } from 'react';
import { ListChecks } from '../../icons';
import { Collapsible } from '../collapsible/collapsible';

export interface ConversationToolGroupProps {
  label: string;
  icon?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export const ConversationToolGroup = memo(function ConversationToolGroup({
  label,
  icon = <ListChecks />,
  open,
  onOpenChange,
  children,
}: ConversationToolGroupProps) {
  return (
    <Collapsible
      title={label}
      icon={icon}
      appearance="inline"
      open={open}
      onOpenChange={onOpenChange}
    >
      <ul aria-label={label} className="grid min-w-0 gap-1">
        {Children.map(children, (child) => child != null && <li className="min-w-0">{child}</li>)}
      </ul>
    </Collapsible>
  );
});
