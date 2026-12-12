import { useVirtualizer } from '@tanstack/react-virtual';
import { type ChangeEvent, type MouseEvent, memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Tag } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { normalizeLabelHexColor, type PullRequestLabelView } from './pull-request-presentation';

export interface PullRequestLabelPickerLabels {
  readonly trigger: string;
  readonly searchPlaceholder: string;
  readonly empty: string;
  readonly apply: string;
}

export interface PullRequestLabelPickerProps {
  readonly availableLabels: readonly PullRequestLabelView[];
  readonly selectedNames: readonly string[];
  readonly busy?: boolean;
  readonly labels: PullRequestLabelPickerLabels;
  readonly onApply: (nextLabels: readonly string[]) => void;
}

export const PullRequestLabelPicker = memo(function PullRequestLabelPicker({
  availableLabels,
  selectedNames,
  busy = false,
  labels,
  onApply,
}: PullRequestLabelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<string[]>([...selectedNames]);
  const listRef = useRef<HTMLDivElement | null>(null);

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (nextOpen) {
      setDraft([...selectedNames]);
      setQuery('');
    }
    setOpen(nextOpen);
  });

  const handleQueryChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  });

  const handleToggle = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const name = event.currentTarget.dataset.label;
    if (!name) {
      return;
    }
    setDraft((prev) =>
      prev.some((item) => item.toLowerCase() === name.toLowerCase())
        ? prev.filter((item) => item.toLowerCase() !== name.toLowerCase())
        : [...prev, name],
    );
  });

  const handleApply = usePersistCallback(() => {
    setOpen(false);
    onApply(draft);
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? availableLabels.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            (item.description ?? '').toLowerCase().includes(q),
        )
      : availableLabels;
  }, [availableLabels, query]);

  const draftSet = useMemo(() => new Set(draft.map((item) => item.toLowerCase())), [draft]);
  const estimateSize = usePersistCallback(() => 30);
  const getItemKey = usePersistCallback((index: number) => filtered[index]?.name ?? index);
  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => listRef.current,
    estimateSize,
    getItemKey,
    overscan: 6,
  });

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        disabled={busy}
        render={
          <Button size="xs" variant="ghost" aria-label={labels.trigger}>
            <Tag aria-hidden className="size-3.5" />
            <span>{labels.trigger}</span>
          </Button>
        }
      />
      <PopoverPopup align="start" side="bottom" className="w-72 p-2.5">
        <Input
          value={query}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchPlaceholder}
          onChange={handleQueryChange}
          className="mb-2 h-7 text-xs"
        />
        {filtered.length === 0 ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">{labels.empty}</p>
        ) : (
          <div ref={listRef} className="max-h-52 overflow-y-auto">
            <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
              {virtualizer.getVirtualItems().map((row) => {
                const item = filtered[row.index];
                if (!item) {
                  return null;
                }
                const dot = normalizeLabelHexColor(item.color);
                const checked = draftSet.has(item.name.toLowerCase());
                return (
                  <div
                    key={row.key}
                    data-index={row.index}
                    ref={virtualizer.measureElement}
                    className="absolute top-0 left-0 w-full"
                    style={{ transform: `translateY(${row.start}px)` }}
                  >
                    <button
                      type="button"
                      data-label={item.name}
                      onClick={handleToggle}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-foreground hover:bg-accent"
                    >
                      <span
                        aria-hidden
                        className="size-2.5 shrink-0 rounded-full bg-muted-foreground"
                        style={dot ? { backgroundColor: dot } : undefined}
                      />
                      <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      {checked ? (
                        <Check aria-hidden className="size-3.5 shrink-0 text-primary" />
                      ) : null}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="mt-2 flex justify-end border-t border-border pt-2">
          <Button size="xs" variant="default" disabled={busy} onClick={handleApply}>
            {labels.apply}
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
});
