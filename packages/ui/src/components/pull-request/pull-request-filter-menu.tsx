import { memo } from 'react';
import { ListFilter, RotateCcw } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuSub } from '../menu/menu-sub';
import { MenuSubPopup } from '../menu/menu-sub-popup';
import { MenuSubTrigger } from '../menu/menu-sub-trigger';
import { MenuTrigger } from '../menu/menu-trigger';
import {
  type PullRequestFilterChoice,
  PullRequestFilterSubmenu,
} from './pull-request-filter-submenu';
import { PullRequestLabelCheckboxItem } from './pull-request-label-checkbox-item';
import type { PullRequestLabelView } from './pull-request-presentation';

export interface PullRequestFilterMenuLabels {
  readonly trigger: string;
  readonly state: string;
  readonly involvement: string;
  readonly repository: string;
  readonly author: string;
  readonly labels: string;
  readonly draft: string;
  readonly review: string;
  readonly checks: string;
  readonly anyLabel: string;
  readonly clearFilters: string;
}

export interface PullRequestFilterMenuProps {
  readonly labels: PullRequestFilterMenuLabels;
  readonly activeCount: number;
  readonly state: string;
  readonly stateOptions: readonly PullRequestFilterChoice[];
  readonly onStateChange: (value: string) => void;
  readonly involvement: string;
  readonly involvementOptions: readonly PullRequestFilterChoice[];
  readonly onInvolvementChange: (value: string) => void;
  readonly repositoryKey: string;
  readonly repositoryOptions: readonly PullRequestFilterChoice[];
  readonly onRepositoryChange: (value: string) => void;
  readonly author: string;
  readonly authorOptions: readonly PullRequestFilterChoice[];
  readonly onAuthorChange: (value: string) => void;
  readonly selectedLabels: readonly string[];
  readonly availableLabels: readonly PullRequestLabelView[];
  readonly onToggleLabel: (name: string) => void;
  readonly draft: string;
  readonly draftOptions: readonly PullRequestFilterChoice[];
  readonly onDraftChange: (value: string) => void;
  readonly reviewStatus: string;
  readonly reviewOptions: readonly PullRequestFilterChoice[];
  readonly onReviewChange: (value: string) => void;
  readonly checksStatus: string;
  readonly checksOptions: readonly PullRequestFilterChoice[];
  readonly onChecksChange: (value: string) => void;
  readonly onClearFilters: () => void;
}

export const PullRequestFilterMenu = memo(function PullRequestFilterMenu({
  labels,
  activeCount,
  state,
  stateOptions,
  onStateChange,
  involvement,
  involvementOptions,
  onInvolvementChange,
  repositoryKey,
  repositoryOptions,
  onRepositoryChange,
  author,
  authorOptions,
  onAuthorChange,
  selectedLabels,
  availableLabels,
  onToggleLabel,
  draft,
  draftOptions,
  onDraftChange,
  reviewStatus,
  reviewOptions,
  onReviewChange,
  checksStatus,
  checksOptions,
  onChecksChange,
  onClearFilters,
}: PullRequestFilterMenuProps) {
  const selectedSet = new Set(selectedLabels.map((item) => item.toLowerCase()));

  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" size="sm" />}>
        <ListFilter aria-hidden className="size-3.5" />
        <span>{labels.trigger}</span>
        {activeCount > 0 ? (
          <span className="rounded-full bg-muted px-1.5 text-2xs text-muted-foreground tabular-nums">
            {activeCount}
          </span>
        ) : null}
      </MenuTrigger>
      <MenuPopup align="end" side="bottom">
        <PullRequestFilterSubmenu
          label={labels.state}
          value={state}
          options={stateOptions}
          onChange={onStateChange}
        />
        <PullRequestFilterSubmenu
          label={labels.involvement}
          value={involvement}
          options={involvementOptions}
          onChange={onInvolvementChange}
        />
        {repositoryOptions.length > 2 ? (
          <PullRequestFilterSubmenu
            label={labels.repository}
            value={repositoryKey}
            options={repositoryOptions}
            onChange={onRepositoryChange}
          />
        ) : null}
        <MenuSeparator />
        {authorOptions.length > 1 ? (
          <PullRequestFilterSubmenu
            label={labels.author}
            value={author}
            options={authorOptions}
            onChange={onAuthorChange}
          />
        ) : null}
        {availableLabels.length > 0 ? (
          <MenuSub>
            <MenuSubTrigger>
              <span className="flex-1">{labels.labels}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {selectedLabels.length === 0 ? labels.anyLabel : String(selectedLabels.length)}
              </span>
            </MenuSubTrigger>
            <MenuSubPopup>
              {availableLabels.slice(0, 30).map((item) => (
                <PullRequestLabelCheckboxItem
                  key={item.name}
                  label={item}
                  checked={selectedSet.has(item.name.toLowerCase())}
                  onToggle={onToggleLabel}
                />
              ))}
            </MenuSubPopup>
          </MenuSub>
        ) : null}
        <PullRequestFilterSubmenu
          label={labels.draft}
          value={draft}
          options={draftOptions}
          onChange={onDraftChange}
        />
        <PullRequestFilterSubmenu
          label={labels.review}
          value={reviewStatus}
          options={reviewOptions}
          onChange={onReviewChange}
        />
        <PullRequestFilterSubmenu
          label={labels.checks}
          value={checksStatus}
          options={checksOptions}
          onChange={onChecksChange}
        />
        {activeCount > 0 ? (
          <>
            <MenuSeparator />
            <MenuItem onClick={onClearFilters}>
              <RotateCcw aria-hidden className="size-3.5" />
              <span>{labels.clearFilters}</span>
            </MenuItem>
          </>
        ) : null}
      </MenuPopup>
    </Menu>
  );
});
