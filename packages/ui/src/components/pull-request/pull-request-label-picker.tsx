import { type ChangeEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Tag } from '../../icons';
import { Button } from '../button/button';
import { Combobox } from '../combobox/combobox';
import { ComboboxItem } from '../combobox/combobox-item';
import { ComboboxList } from '../combobox/combobox-list';
import { ComboboxPopup } from '../combobox/combobox-popup';
import { ComboboxSearchInput } from '../combobox/combobox-search-input';
import { ComboboxTrigger } from '../combobox/combobox-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { normalizeLabelHexColor, type PullRequestLabelView } from './pull-request-presentation';

export interface PullRequestLabelPickerLabels {
  readonly trigger: string;
  readonly searchPlaceholder: string;
  readonly empty: string;
  readonly noMatch?: string;
  readonly disabledReason?: string;
  readonly appliedAria?: string;
}

export interface PullRequestLabelPickerProps {
  readonly availableLabels: readonly PullRequestLabelView[];
  readonly selectedNames: readonly string[];
  readonly allowed?: boolean;
  readonly busy?: boolean;
  readonly labels: PullRequestLabelPickerLabels;
  readonly onApply: (nextLabels: readonly string[]) => void;
}

function sameLabelSelection(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const setA = new Set(a.map((item) => item.toLowerCase()));
  return b.every((item) => setA.has(item.toLowerCase()));
}

export const PullRequestLabelPicker = memo(function PullRequestLabelPicker({
  availableLabels,
  selectedNames,
  allowed = true,
  busy = false,
  labels,
  onApply,
}: PullRequestLabelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<string[]>([...selectedNames]);

  const handleOpenChange = usePersistCallback(
    (nextOpen: boolean, details?: { readonly reason?: string; readonly cancel?: () => void }) => {
      if (!nextOpen && details?.reason === 'item-press') {
        details.cancel?.();
        return;
      }
      if (nextOpen) {
        setDraft([...selectedNames]);
        setQuery('');
        setOpen(true);
        return;
      }
      setOpen(false);
      if (!sameLabelSelection(draft, selectedNames)) {
        onApply(draft);
      }
    },
  );

  const handleQueryChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  });

  const handleValueChange = usePersistCallback((key: string | null) => {
    if (!key) {
      return;
    }
    setDraft((prev) =>
      prev.some((item) => item.toLowerCase() === key.toLowerCase())
        ? prev.filter((item) => item.toLowerCase() !== key.toLowerCase())
        : [...prev, key],
    );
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

  const keys = useMemo(() => filtered.map((item) => item.name), [filtered]);
  const draftSet = useMemo(() => new Set(draft.map((item) => item.toLowerCase())), [draft]);

  if (!allowed) {
    return (
      <SharedTooltipTrigger label={labels.disabledReason ?? labels.trigger} side="bottom">
        <Button size="icon-xs" variant="ghost" aria-disabled="true" aria-label={labels.trigger}>
          <Tag aria-hidden className="size-3.5" />
        </Button>
      </SharedTooltipTrigger>
    );
  }

  return (
    <Combobox
      modal
      items={keys}
      filteredItems={keys}
      filter={null}
      autoHighlight
      value={null}
      onValueChange={handleValueChange}
      open={open}
      onOpenChange={handleOpenChange}
    >
      <ComboboxTrigger
        disabled={busy}
        render={
          <Button size="icon-xs" variant="ghost" aria-label={labels.trigger}>
            <Tag aria-hidden className="size-3.5" />
          </Button>
        }
      />
      <ComboboxPopup align="start" side="bottom" className="w-72">
        <ComboboxSearchInput
          aria-label={labels.searchPlaceholder}
          placeholder={labels.searchPlaceholder}
          value={query}
          onChange={handleQueryChange}
        />
        <ComboboxList scrollAreaClassName="max-h-72">
          {filtered.length === 0 ? (
            <p className="p-2 text-xs text-muted-foreground">
              {query.trim().length > 0 ? (labels.noMatch ?? labels.empty) : labels.empty}
            </p>
          ) : (
            filtered.map((item, index) => {
              const dot = normalizeLabelHexColor(item.color);
              const checked = draftSet.has(item.name.toLowerCase());
              return (
                <ComboboxItem key={item.name} hideIndicator index={index} value={item.name}>
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full bg-muted-foreground"
                    style={dot ? { backgroundColor: dot } : undefined}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {item.name}
                    {item.description ? (
                      <span className="text-muted-foreground"> · {item.description}</span>
                    ) : null}
                  </span>
                  {checked ? (
                    <Check
                      aria-label={labels.appliedAria}
                      aria-hidden={labels.appliedAria ? undefined : true}
                      className="size-3.5 shrink-0"
                    />
                  ) : null}
                </ComboboxItem>
              );
            })
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
});
