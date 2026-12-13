import { memo, type ReactNode, type RefObject } from 'react';
import { Maximize2, Minimize2, PanelRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { WorkspaceBreadcrumb } from '../conversation-details/workspace-breadcrumb';
import { WorkspaceBreadcrumbItem } from '../conversation-details/workspace-breadcrumb-item';
import { WorkspaceBreadcrumbSeparator } from '../conversation-details/workspace-breadcrumb-separator';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import {
  PullRequestCompactFilterMenu,
  type PullRequestCompactOption,
} from './pull-request-compact-filter-menu';
import { PullRequestExpandableSearch } from './pull-request-expandable-search';

export interface PullRequestListHeaderLabels {
  readonly pageTitle: string;
  readonly breadcrumbAriaLabel: string;
  readonly filterByState: string;
  readonly filterByInvolvement: string;
  readonly searchPullRequests: string;
  readonly refreshPullRequests: string;
  readonly toggleRightPanel: string;
  readonly rightPanelUnavailable: string;
  readonly maximizePanel: string;
  readonly restorePanel: string;
}

export interface PullRequestListHeaderProps {
  readonly condensed: boolean;
  readonly searchOpen: boolean;
  readonly searchValue: string;
  readonly searchInput: ReactNode;
  readonly topbarSearchRef?: RefObject<HTMLDivElement | null>;
  readonly refreshing: boolean;
  readonly state: string;
  readonly stateOptions: readonly PullRequestCompactOption[];
  readonly involvement: string;
  readonly involvementOptions: readonly PullRequestCompactOption[];
  readonly rightPanelAvailable: boolean;
  readonly rightPanelOpen: boolean;
  readonly rightPanelMaximized: boolean;
  readonly showRightPanelControl?: boolean;
  readonly labels: PullRequestListHeaderLabels;
  readonly onStateChange: (value: string) => void;
  readonly onInvolvementChange: (value: string) => void;
  readonly onSearchOpenChange: (open: boolean) => void;
  readonly onSearchFocusWithin?: (focused: boolean) => void;
  readonly onRefresh: () => void;
  readonly onToggleRightPanel: () => void;
  readonly onToggleRightPanelMaximized: () => void;
}

export const PullRequestListHeader = memo(function PullRequestListHeader({
  condensed,
  searchOpen,
  searchValue,
  searchInput,
  topbarSearchRef,
  refreshing,
  state,
  stateOptions,
  involvement,
  involvementOptions,
  rightPanelAvailable,
  rightPanelOpen,
  rightPanelMaximized,
  showRightPanelControl = true,
  labels,
  onStateChange,
  onInvolvementChange,
  onSearchOpenChange,
  onSearchFocusWithin,
  onRefresh,
  onToggleRightPanel,
  onToggleRightPanelMaximized,
}: PullRequestListHeaderProps) {
  const searchExpanded = searchOpen || searchValue.length > 0;
  const panelTooltip = rightPanelAvailable ? labels.toggleRightPanel : labels.rightPanelUnavailable;
  const maxTooltip = rightPanelMaximized ? labels.restorePanel : labels.maximizePanel;

  return (
    <header className="baton-drag-region relative flex h-(--baton-workspace-topbar-height) min-h-(--baton-workspace-topbar-height) max-h-(--baton-workspace-topbar-height) shrink-0 items-center gap-3 bg-background pl-(--baton-workspace-gutter-start) pr-(--baton-workspace-gutter-end) group-data-[state=collapsed]/sidebar-wrapper:pl-[var(--baton-workspace-titlebar-content-left)]">
      {condensed ? (
        <WorkspaceBreadcrumb ariaLabel={labels.breadcrumbAriaLabel} className="overflow-hidden">
          <WorkspaceBreadcrumbItem current className={cn(searchExpanded && 'sr-only')}>
            <h1 className="truncate">{labels.pageTitle}</h1>
          </WorkspaceBreadcrumbItem>
          {searchExpanded ? null : <WorkspaceBreadcrumbSeparator />}
          <WorkspaceBreadcrumbItem className="shrink gap-1.5">
            <PullRequestCompactFilterMenu
              label={labels.filterByState}
              value={state}
              options={stateOptions}
              onChange={onStateChange}
              className="shrink-0"
            />
            <PullRequestCompactFilterMenu
              label={labels.filterByInvolvement}
              value={involvement}
              options={involvementOptions}
              onChange={onInvolvementChange}
            />
          </WorkspaceBreadcrumbItem>
        </WorkspaceBreadcrumb>
      ) : (
        <WorkspaceBreadcrumb ariaLabel={labels.breadcrumbAriaLabel}>
          <WorkspaceBreadcrumbItem current>
            <h1 className="truncate">{labels.pageTitle}</h1>
          </WorkspaceBreadcrumbItem>
        </WorkspaceBreadcrumb>
      )}
      <div className="min-w-0 flex-1" />
      {condensed ? (
        <div
          ref={topbarSearchRef}
          className="flex shrink items-center gap-1.5 [-webkit-app-region:no-drag]"
        >
          <PullRequestExpandableSearch
            searchInput={searchInput}
            searchValue={searchValue}
            open={searchOpen}
            label={labels.searchPullRequests}
            onOpenChange={onSearchOpenChange}
            onFocusWithin={onSearchFocusWithin}
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={labels.refreshPullRequests}
            disabled={refreshing}
            onClick={onRefresh}
          >
            <RefreshIcon size="md" refreshing={refreshing} />
          </Button>
        </div>
      ) : null}
      {showRightPanelControl ? (
        <div className="flex shrink-0 items-center gap-1 [-webkit-app-region:no-drag]">
          {rightPanelOpen ? (
            <SharedTooltipTrigger label={maxTooltip} side="bottom">
              <Toggle
                variant="ghost"
                size="sm"
                pressed={rightPanelMaximized}
                aria-label={maxTooltip}
                onPressedChange={onToggleRightPanelMaximized}
              >
                {rightPanelMaximized ? (
                  <Minimize2 className="size-4" aria-hidden />
                ) : (
                  <Maximize2 className="size-4" aria-hidden />
                )}
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          <SharedTooltipTrigger label={panelTooltip} side="bottom">
            <span className="flex shrink-0">
              <Toggle
                variant="ghost"
                size="sm"
                pressed={rightPanelOpen}
                disabled={!rightPanelAvailable}
                aria-label={labels.toggleRightPanel}
                data-right-panel-toggle=""
                onPressedChange={onToggleRightPanel}
              >
                <PanelRight className="size-4" aria-hidden />
              </Toggle>
            </span>
          </SharedTooltipTrigger>
        </div>
      ) : null}
    </header>
  );
});
