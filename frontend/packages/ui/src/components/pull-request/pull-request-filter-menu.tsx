import { memo } from 'react';
import { ListFilter, RotateCcw } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';
import {
  type PullRequestAuthorOption,
  PullRequestFilterAuthorSubmenu,
} from './pull-request-filter-author-submenu';
import {
  PullRequestFilterLabelsSubmenu,
  type PullRequestLabelOption,
} from './pull-request-filter-labels-submenu';
import {
  type PullRequestFilterChoice,
  PullRequestFilterSubmenu,
} from './pull-request-filter-submenu';

export interface PullRequestFilterMenuLabels {
  readonly trigger: string;
  readonly state: string;
  readonly involvement: string;
  readonly project: string;
  readonly author: string;
  readonly labels: string;
  readonly draft: string;
  readonly review: string;
  readonly checks: string;
  readonly anyone: string;
  readonly anyLabel: string;
  readonly searchAuthorsPlaceholder: string;
  readonly noAuthorsFound: string;
  readonly formatAuthorMergedCount: (count: number) => string;
  readonly searchLabelsPlaceholder: string;
  readonly noLabelsFound: string;
  readonly formatSelectedLabelsCount: (count: number) => string;
  readonly unavailableSuffix: string;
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
  readonly projectOptions: readonly PullRequestFilterChoice[];
  readonly onRepositoryChange: (value: string) => void;
  readonly author: string;
  readonly authorOptions: readonly PullRequestAuthorOption[];
  readonly onAuthorChange: (value: string) => void;
  readonly selectedLabels: readonly string[];
  readonly availableLabels: readonly PullRequestLabelOption[];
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
  projectOptions,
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
  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" />}>
        <ListFilter aria-hidden className="size-4" />
        <span>{labels.trigger}</span>
        {activeCount > 0 ? (
          <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">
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
        <MenuSeparator />
        <PullRequestFilterAuthorSubmenu
          label={labels.author}
          value={author}
          options={authorOptions}
          anyoneLabel={labels.anyone}
          searchPlaceholder={labels.searchAuthorsPlaceholder}
          emptyLabel={labels.noAuthorsFound}
          formatMergedCount={labels.formatAuthorMergedCount}
          onChange={onAuthorChange}
        />
        <PullRequestFilterLabelsSubmenu
          label={labels.labels}
          selectedLabels={selectedLabels}
          availableLabels={availableLabels}
          anyLabel={labels.anyLabel}
          selectedCountText={labels.formatSelectedLabelsCount(selectedLabels.length)}
          searchPlaceholder={labels.searchLabelsPlaceholder}
          emptyLabel={labels.noLabelsFound}
          onToggleLabel={onToggleLabel}
        />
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
        {projectOptions.length > 1 ? (
          <>
            <MenuSeparator />
            <PullRequestFilterSubmenu
              label={labels.project}
              value={repositoryKey}
              options={projectOptions}
              unavailableSuffix={labels.unavailableSuffix}
              onChange={onRepositoryChange}
            />
          </>
        ) : null}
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
