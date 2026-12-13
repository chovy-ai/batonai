import { type ChangeEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Layers, UserRound } from '../../icons';
import { MenuItem } from '../menu/menu-item';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuRadioItemIndicator } from '../menu/menu-radio-item-indicator';
import { MenuSearchInput } from '../menu/menu-search-input';
import { MenuSub } from '../menu/menu-sub';
import { MenuSubPopup } from '../menu/menu-sub-popup';
import { MenuSubTrigger } from '../menu/menu-sub-trigger';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import type { PullRequestActorView } from './pull-request-presentation';

export interface PullRequestAuthorOption {
  readonly actor: PullRequestActorView;
  readonly count: number;
  readonly mergedCount: number;
}

export interface PullRequestFilterAuthorSubmenuProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly PullRequestAuthorOption[];
  readonly anyoneLabel: string;
  readonly searchPlaceholder: string;
  readonly emptyLabel: string;
  readonly formatMergedCount: (count: number) => string;
  readonly onChange: (author: string) => void;
}

export const PullRequestFilterAuthorSubmenu = memo(function PullRequestFilterAuthorSubmenu({
  label,
  value,
  options,
  anyoneLabel,
  searchPlaceholder,
  emptyLabel,
  formatMergedCount,
  onChange,
}: PullRequestFilterAuthorSubmenuProps) {
  const [query, setQuery] = useState('');

  const handleSearchChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  });

  const handleValueChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && next.toLowerCase() !== value.toLowerCase()) {
      onChange(next);
    }
  });

  const visible = useMemo(() => {
    const loginKey = value.toLowerCase();
    const needle = query.trim().toLowerCase();
    const selectedOption = value
      ? (options.find((item) => item.actor.login.toLowerCase() === loginKey) ?? {
          actor: { login: value },
          count: 0,
          mergedCount: 0,
        })
      : undefined;
    const filtered = options.filter(
      (item) =>
        item.actor.login.toLowerCase() !== loginKey &&
        (!needle || item.actor.login.toLowerCase().includes(needle)),
    );
    return [...(selectedOption ? [selectedOption] : []), ...filtered].slice(0, 30);
  }, [options, query, value]);

  const radioValue = useMemo(() => {
    if (!value) {
      return '';
    }
    const found = options.find((item) => item.actor.login.toLowerCase() === value.toLowerCase());
    return found?.actor.login ?? value;
  }, [options, value]);

  return (
    <MenuSub>
      <MenuSubTrigger>
        <UserRound aria-hidden className="size-3.5 shrink-0" />
        <span className="flex-1">{label}</span>
        <span className="min-w-0 max-w-32 truncate text-xs text-muted-foreground">
          {value || anyoneLabel}
        </span>
      </MenuSubTrigger>
      <MenuSubPopup>
        <MenuSearchInput
          value={query}
          onChange={handleSearchChange}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
        />
        <MenuRadioGroup value={radioValue} onValueChange={handleValueChange}>
          <MenuRadioItem value="">
            <span className="flex min-w-0 items-center gap-2">
              <Layers aria-hidden className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{anyoneLabel}</span>
              <MenuRadioItemIndicator />
            </span>
          </MenuRadioItem>
          {visible.map((option) => (
            <MenuRadioItem key={option.actor.login.toLowerCase()} value={option.actor.login}>
              <span className="flex min-w-0 items-center gap-2">
                <PullRequestActorAvatar actor={option.actor} />
                <span className="min-w-0 flex-1 truncate">{option.actor.login}</span>
                {option.mergedCount > 0 ? (
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatMergedCount(option.mergedCount)}
                  </span>
                ) : null}
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
          {visible.length === 0 ? <MenuItem disabled>{emptyLabel}</MenuItem> : null}
        </MenuRadioGroup>
      </MenuSubPopup>
    </MenuSub>
  );
});
