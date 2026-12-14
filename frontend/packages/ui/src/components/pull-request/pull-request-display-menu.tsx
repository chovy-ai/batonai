import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, SlidersHorizontal } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuGroupLabel } from '../menu/menu-group-label';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuRadioItemIndicator } from '../menu/menu-radio-item-indicator';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';
import type { PullRequestFilterChoice } from './pull-request-filter-submenu';

export interface PullRequestDisplayMenuLabels {
  readonly trigger: string;
  readonly sortBy: string;
  readonly groupBy: string;
  readonly directionAsc: string;
  readonly directionDesc: string;
}

export interface PullRequestDisplayMenuProps {
  readonly labels: PullRequestDisplayMenuLabels;
  readonly sortField: string;
  readonly sortDirection: 'asc' | 'desc';
  readonly sortOptions: readonly PullRequestFilterChoice[];
  readonly onSortFieldChange: (field: string) => void;
  readonly onToggleDirection: () => void;
  readonly groupBy: string;
  readonly groupOptions: readonly PullRequestFilterChoice[];
  readonly onGroupByChange: (groupBy: string) => void;
}

export const PullRequestDisplayMenu = memo(function PullRequestDisplayMenu({
  labels,
  sortField,
  sortDirection,
  sortOptions,
  onSortFieldChange,
  onToggleDirection,
  groupBy,
  groupOptions,
  onGroupByChange,
}: PullRequestDisplayMenuProps) {
  const handleSortChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && next !== sortField) {
      onSortFieldChange(next);
    }
  });

  const handleGroupChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && next !== groupBy) {
      onGroupByChange(next);
    }
  });

  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" size="sm" />}>
        <SlidersHorizontal aria-hidden className="size-3.5" />
        <span>{labels.trigger}</span>
      </MenuTrigger>
      <MenuPopup align="end" side="bottom">
        <MenuRadioGroup value={sortField} onValueChange={handleSortChange}>
          <MenuGroupLabel>{labels.sortBy}</MenuGroupLabel>
          {sortOptions.map((option) => (
            <MenuRadioItem key={option.value} value={option.value}>
              <span className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        <MenuItem onClick={onToggleDirection}>
          {sortDirection === 'desc' ? (
            <ArrowDownWideNarrow aria-hidden className="size-3.5" />
          ) : (
            <ArrowUpNarrowWide aria-hidden className="size-3.5" />
          )}
          <span>{sortDirection === 'desc' ? labels.directionDesc : labels.directionAsc}</span>
        </MenuItem>
        <MenuSeparator />
        <MenuRadioGroup value={groupBy} onValueChange={handleGroupChange}>
          <MenuGroupLabel>{labels.groupBy}</MenuGroupLabel>
          {groupOptions.map((option) => (
            <MenuRadioItem key={option.value} value={option.value}>
              <span className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
});
