import { type ChangeEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Tag } from '../../icons';
import { MenuItem } from '../menu/menu-item';
import { MenuSearchInput } from '../menu/menu-search-input';
import { MenuSub } from '../menu/menu-sub';
import { MenuSubPopup } from '../menu/menu-sub-popup';
import { MenuSubTrigger } from '../menu/menu-sub-trigger';
import { PullRequestLabelCheckboxItem } from './pull-request-label-checkbox-item';
import type { PullRequestLabelView } from './pull-request-presentation';

export interface PullRequestLabelOption extends PullRequestLabelView {
  readonly count?: number;
}

export interface PullRequestFilterLabelsSubmenuProps {
  readonly label: string;
  readonly selectedLabels: readonly string[];
  readonly availableLabels: readonly PullRequestLabelOption[];
  readonly anyLabel: string;
  readonly selectedCountText: string;
  readonly searchPlaceholder: string;
  readonly emptyLabel: string;
  readonly onToggleLabel: (name: string) => void;
}

export const PullRequestFilterLabelsSubmenu = memo(function PullRequestFilterLabelsSubmenu({
  label,
  selectedLabels,
  availableLabels,
  anyLabel,
  selectedCountText,
  searchPlaceholder,
  emptyLabel,
  onToggleLabel,
}: PullRequestFilterLabelsSubmenuProps) {
  const [query, setQuery] = useState('');

  const handleSearchChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  });

  const selectedSet = useMemo(
    () => new Set(selectedLabels.map((item) => item.toLowerCase())),
    [selectedLabels],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const byName = new Map(availableLabels.map((item) => [item.name.toLowerCase(), item]));
    const pinned: PullRequestLabelOption[] = selectedLabels.map((name) => {
      const known = byName.get(name.toLowerCase());
      return known ?? { name, count: 0 };
    });
    const pinnedKeys = new Set(pinned.map((item) => item.name.toLowerCase()));
    const rest = availableLabels.filter(
      (item) =>
        !pinnedKeys.has(item.name.toLowerCase()) &&
        (!needle || item.name.toLowerCase().includes(needle)),
    );
    const filteredPinned = needle
      ? pinned.filter((item) => item.name.toLowerCase().includes(needle))
      : pinned;
    return [...filteredPinned, ...rest].slice(0, 40);
  }, [availableLabels, query, selectedLabels]);

  return (
    <MenuSub>
      <MenuSubTrigger>
        <Tag aria-hidden className="size-3.5 shrink-0" />
        <span className="flex-1">{label}</span>
        <span className="min-w-0 max-w-32 truncate text-xs text-muted-foreground">
          {selectedLabels.length === 0 ? anyLabel : selectedCountText}
        </span>
      </MenuSubTrigger>
      <MenuSubPopup>
        <MenuSearchInput
          value={query}
          onChange={handleSearchChange}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
        />
        {visible.length === 0 ? <MenuItem disabled>{emptyLabel}</MenuItem> : null}
        {visible.map((item) => (
          <PullRequestLabelCheckboxItem
            key={item.name.toLowerCase()}
            label={item}
            count={item.count}
            checked={selectedSet.has(item.name.toLowerCase())}
            onToggle={onToggleLabel}
          />
        ))}
      </MenuSubPopup>
    </MenuSub>
  );
});
