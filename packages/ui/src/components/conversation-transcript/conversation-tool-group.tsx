import { memo, type ReactNode } from 'react';
import { ListChecks } from '../../icons';
import { Collapsible } from '../collapsible/collapsible';

export interface ConversationToolGroupProps {
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export const ConversationToolGroup = memo(function ConversationToolGroup({
  label,
  open,
  onOpenChange,
  children,
}: ConversationToolGroupProps) {
  return (
    <Collapsible
      title={label}
      icon={<ListChecks />}
      appearance="inline"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="grid min-w-0 gap-1">{children}</div>
    </Collapsible>
  );
});
