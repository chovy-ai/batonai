import { memo, type ReactNode, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Search } from '../../icons';
import { Button } from '../button/button';

export interface PullRequestExpandableSearchProps {
  readonly searchInput: ReactNode;
  readonly searchValue: string;
  readonly open: boolean;
  readonly label: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onFocusWithin?: (focused: boolean) => void;
}

export const PullRequestExpandableSearch = memo(function PullRequestExpandableSearch({
  searchInput,
  searchValue,
  open,
  label,
  onOpenChange,
  onFocusWithin,
}: PullRequestExpandableSearchProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const expanded = open || searchValue.length > 0;

  useEffect(() => {
    if (!open) {
      return;
    }
    containerRef.current?.querySelector('input')?.focus();
  }, [open]);

  const handleOpen = usePersistCallback(() => {
    onOpenChange(true);
  });

  const handleFocusIn = usePersistCallback(() => {
    onFocusWithin?.(true);
    onOpenChange(true);
  });

  const handleFocusOut = usePersistCallback((event: FocusEvent) => {
    const container = containerRef.current;
    if (
      container &&
      event.relatedTarget instanceof Node &&
      container.contains(event.relatedTarget)
    ) {
      return;
    }
    onFocusWithin?.(false);
    onOpenChange(false);
  });

  useEffect(() => {
    if (!expanded) {
      return;
    }
    const container = containerRef.current;
    if (!container) {
      return;
    }
    container.addEventListener('focusin', handleFocusIn);
    container.addEventListener('focusout', handleFocusOut);
    return () => {
      container.removeEventListener('focusin', handleFocusIn);
      container.removeEventListener('focusout', handleFocusOut);
    };
  }, [expanded]);

  if (expanded) {
    return (
      <div ref={containerRef} className="w-56 min-w-24 shrink [-webkit-app-region:no-drag]">
        {searchInput}
      </div>
    );
  }

  return (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label={label}
      onClick={handleOpen}
      className="[-webkit-app-region:no-drag]"
    >
      <Search className="size-4" aria-hidden />
    </Button>
  );
});
