import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight } from '../../icons';
import { Button } from '../button/button';

export interface ConversationWorkToggleProps {
  label: string;
  open: boolean;
  controls?: string;
  onOpenChange: (open: boolean) => void;
}

export const ConversationWorkToggle = memo(function ConversationWorkToggle({
  label,
  open,
  controls,
  onOpenChange,
}: ConversationWorkToggleProps) {
  const toggle = usePersistCallback(() => onOpenChange(!open));
  return (
    <div className="-ms-2 flex [&>button]:gap-1 [&>button]:px-2 [&>button]:font-normal [&>button]:leading-(--baton-leading-caption) [&>button]:text-muted-foreground">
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
  );
});
