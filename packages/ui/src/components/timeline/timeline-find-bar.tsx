import { type ChangeEvent, type KeyboardEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronUp, Search, X } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';

export interface TimelineFindBarLabels {
  readonly placeholder: string;
  readonly previous: string;
  readonly next: string;
  readonly close: string;
}

export interface TimelineFindBarProps {
  readonly open: boolean;
  readonly query: string;
  readonly matchCount: number;
  readonly activeMatchIndex: number;
  readonly labels: TimelineFindBarLabels;
  readonly onQueryChange: (query: string) => void;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onClose: () => void;
}

export const TimelineFindBar = memo(function TimelineFindBar({
  open,
  query,
  matchCount,
  activeMatchIndex,
  labels,
  onQueryChange,
  onPrevious,
  onNext,
  onClose,
}: TimelineFindBarProps) {
  const handleInputChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onQueryChange(event.target.value);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) {
        onPrevious();
      } else {
        onNext();
      }
    }
  });

  if (!open) {
    return null;
  }

  const counterText =
    matchCount > 0 ? `${activeMatchIndex + 1} / ${matchCount}` : query.trim() ? '0 / 0' : '';

  return (
    <div
      data-slot="timeline-find-bar"
      className="flex items-center gap-1.5 border-b border-border bg-card px-3 py-1.5"
    >
      <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <Input
        autoFocus
        size="sm"
        value={query}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder={labels.placeholder}
        className="max-w-xs"
      />
      {counterText ? (
        <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">{counterText}</span>
      ) : null}
      <Button
        variant="ghost"
        size="icon-xs"
        disabled={matchCount === 0}
        aria-label={labels.previous}
        onClick={onPrevious}
      >
        <ChevronUp className="size-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        disabled={matchCount === 0}
        aria-label={labels.next}
        onClick={onNext}
      >
        <ChevronDown className="size-3.5" />
      </Button>
      <Button variant="ghost" size="icon-xs" aria-label={labels.close} onClick={onClose}>
        <X className="size-3.5" />
      </Button>
    </div>
  );
});
