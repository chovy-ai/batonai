import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  ArrowUpRight,
  Copy,
  GitPullRequestArrow,
  GitPullRequestClosed,
  Link2,
  MoreHorizontal,
} from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuShortcut } from '../menu/menu-shortcut';
import { MenuTrigger } from '../menu/menu-trigger';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestActionsMenuOpenSection } from './pull-request-actions-menu-open-section';
import type {
  PullRequestActionsMenuLabels,
  PullRequestActionsMenuProps,
} from './pull-request-actions-menu-types';
import { useInlineActionConfirm } from './use-inline-action-confirm';

export type { PullRequestActionsMenuLabels, PullRequestActionsMenuProps };

export const PullRequestActionsMenu = memo(function PullRequestActionsMenu({
  pullRequestKey = 'default',
  status,
  isDraft,
  autoMergeEnabled,
  allowAutoMerge,
  refreshing = false,
  busy = false,
  showMergeNow = false,
  showUpdateBranch = false,
  showMergeOptions = true,
  selectedMergeMethod = 'squash',
  deleteBranchAfterMerge = false,
  copyLinkShortcut,
  copyNumberShortcut,
  labels,
  onRefresh,
  onSetDraft,
  onMarkReady,
  onMergeNow,
  onToggleAutoMerge,
  onUpdateBranch,
  onChangeBaseBranch,
  onSelectMergeMethod,
  onDeleteBranchChange,
  onOpenExternal,
  onCopyLink,
  onCopyNumber,
  onClose,
  onReopen,
}: PullRequestActionsMenuProps) {
  const inlineConfirm = useInlineActionConfirm(pullRequestKey);
  const isOpen = status === 'open';
  const isClosed = status === 'closed';

  const handleCloseClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    inlineConfirm.trigger('close', event.currentTarget, () => {
      onClose();
    });
  });

  const handleDisarm = usePersistCallback(() => {
    inlineConfirm.disarm();
  });

  const triggerLabel = refreshing ? (labels.refreshing ?? labels.refresh) : labels.moreActions;
  const closeArmed = inlineConfirm.isArmed('close');

  return (
    <Menu>
      <SharedTooltipTrigger label={triggerLabel}>
        <MenuTrigger
          render={<Button size="icon-xs" variant="ghost-muted" aria-label={triggerLabel} />}
        >
          {refreshing ? (
            <RefreshIcon refreshing size="md" />
          ) : (
            <MoreHorizontal aria-hidden className="size-4" />
          )}
        </MenuTrigger>
      </SharedTooltipTrigger>
      <MenuPopup align="end" side="bottom">
        <MenuItem disabled={refreshing} onClick={onRefresh}>
          <RefreshIcon size="sm" refreshing={refreshing} />
          <span>{labels.refresh}</span>
        </MenuItem>
        <MenuSeparator />
        {isOpen ? (
          <PullRequestActionsMenuOpenSection
            isDraft={isDraft}
            autoMergeEnabled={autoMergeEnabled}
            allowAutoMerge={allowAutoMerge}
            busy={busy}
            showMergeNow={showMergeNow}
            showUpdateBranch={showUpdateBranch}
            showMergeOptions={showMergeOptions}
            selectedMergeMethod={selectedMergeMethod}
            deleteBranchAfterMerge={deleteBranchAfterMerge}
            labels={labels}
            inlineConfirm={inlineConfirm}
            onSetDraft={onSetDraft}
            onMarkReady={onMarkReady}
            onMergeNow={onMergeNow}
            onToggleAutoMerge={onToggleAutoMerge}
            onUpdateBranch={onUpdateBranch}
            onChangeBaseBranch={onChangeBaseBranch}
            onSelectMergeMethod={onSelectMergeMethod}
            onDeleteBranchChange={onDeleteBranchChange}
          />
        ) : null}
        <MenuItem onClick={onOpenExternal}>
          <ArrowUpRight aria-hidden className="size-3.5" />
          <span>{labels.openOnGithub}</span>
        </MenuItem>
        <MenuItem onClick={onCopyLink}>
          <Link2 aria-hidden className="size-3.5" />
          <span>{labels.copyLink}</span>
          {copyLinkShortcut ? <MenuShortcut>{copyLinkShortcut}</MenuShortcut> : null}
        </MenuItem>
        {onCopyNumber ? (
          <MenuItem onClick={onCopyNumber}>
            <Copy aria-hidden className="size-3.5" />
            <span>{labels.copyNumber ?? 'Copy PR number'}</span>
            {copyNumberShortcut ? <MenuShortcut>{copyNumberShortcut}</MenuShortcut> : null}
          </MenuItem>
        ) : null}
        {isOpen ? (
          <>
            <MenuSeparator />
            <MenuItem
              ref={inlineConfirm.getRef('close')}
              variant="destructive"
              closeOnClick={closeArmed}
              disabled={busy}
              onClick={handleCloseClick}
              onBlur={handleDisarm}
            >
              <GitPullRequestClosed aria-hidden className="size-3.5" />
              <span>{closeArmed ? (labels.confirmClose ?? 'Confirm close?') : labels.closePr}</span>
            </MenuItem>
          </>
        ) : isClosed ? (
          <>
            <MenuSeparator />
            <MenuItem disabled={busy} onClick={onReopen}>
              <GitPullRequestArrow aria-hidden className="size-3.5" />
              <span>{labels.reopenPr}</span>
            </MenuItem>
          </>
        ) : null}
      </MenuPopup>
    </Menu>
  );
});
