import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useEffect,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronUp, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { InputGroup } from '../input-group/input-group';
import { InputGroupAddon } from '../input-group/input-group-addon';
import { InputGroupInput } from '../input-group/input-group-input';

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
  readonly focusRequestId?: number;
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
  focusRequestId = 0,
  labels,
  onQueryChange,
  onPrevious,
  onNext,
  onClose,
}: TimelineFindBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastFocusIdRef = useRef(-1);

  useEffect(() => {
    if (!open) {
      lastFocusIdRef.current = -1;
      return;
    }
    if (lastFocusIdRef.current !== focusRequestId) {
      lastFocusIdRef.current = focusRequestId;
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusRequestId, open]);

  const handleInputChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onQueryChange(event.target.value);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (event.shiftKey) {
        onPrevious();
      } else {
        onNext();
      }
    }
  });

  const handleStopContextMenu = usePersistCallback((event: MouseEvent<HTMLFieldSetElement>) => {
    event.stopPropagation();
  });

  if (!open) {
    return null;
  }

  const hasQuery = query.trim().length > 0;
  const noResults = hasQuery && matchCount === 0;
  const counterText =
    matchCount > 0 ? `${activeMatchIndex + 1} / ${matchCount}` : hasQuery ? '0 / 0' : '';

  return (
    <div
      data-slot="timeline-find-bar"
      data-thread-find-bar="true"
      className="absolute top-3 right-3 z-40 w-[min(var(--baton-conversation-details-panel-width),calc(100%-1.5rem))] transition-opacity duration-150 ease-out starting:opacity-0 motion-reduce:transition-none"
    >
      <InputGroup
        variant="popover"
        size="lg"
        role="search"
        aria-label={labels.placeholder}
        onContextMenu={handleStopContextMenu}
        className="w-full"
      >
        <InputGroupInput
          ref={inputRef}
          type="search"
          size="sm"
          value={query}
          aria-label={labels.placeholder}
          placeholder={labels.placeholder}
          maxLength={200}
          spellCheck={false}
          autoComplete="off"
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
        />
        <InputGroupAddon align="inline-end" inset="pill">
          <span aria-live="polite" className="sr-only">
            {counterText}
          </span>
          {counterText ? (
            <span
              aria-hidden
              className={cn(
                'min-w-10 text-center text-xs tabular-nums',
                noResults ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {counterText}
            </span>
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
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
});
