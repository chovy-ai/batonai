import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { GitBranch, GitMerge, GitPullRequestArrow, GitPullRequestDraft } from '../../icons';
import { MenuItem } from '../menu/menu-item';
import { MenuSeparator } from '../menu/menu-separator';
import { PullRequestActionsMenuMergeSection } from './pull-request-actions-menu-merge-section';
import type { PullRequestActionsMenuLabels } from './pull-request-actions-menu-types';
import type { PullRequestMergeMethodKind } from './pull-request-merge-button';
import type { InlineActionConfirmController } from './use-inline-action-confirm';

export interface PullRequestActionsMenuOpenSectionProps {
  readonly isDraft: boolean;
  readonly autoMergeEnabled: boolean;
  readonly allowAutoMerge: boolean;
  readonly busy: boolean;
  readonly showMergeNow: boolean;
  readonly showUpdateBranch: boolean;
  readonly showMergeOptions: boolean;
  readonly selectedMergeMethod: PullRequestMergeMethodKind;
  readonly deleteBranchAfterMerge: boolean;
  readonly labels: PullRequestActionsMenuLabels;
  readonly inlineConfirm: InlineActionConfirmController;
  readonly onSetDraft: () => void;
  readonly onMarkReady: () => void;
  readonly onMergeNow?: () => void;
  readonly onToggleAutoMerge: () => void;
  readonly onUpdateBranch: () => void;
  readonly onChangeBaseBranch?: () => void;
  readonly onSelectMergeMethod?: (method: PullRequestMergeMethodKind) => void;
  readonly onDeleteBranchChange?: (checked: boolean) => void;
}

export const PullRequestActionsMenuOpenSection = memo(function PullRequestActionsMenuOpenSection({
  isDraft,
  autoMergeEnabled,
  allowAutoMerge,
  busy,
  showMergeNow,
  showUpdateBranch,
  showMergeOptions,
  selectedMergeMethod,
  deleteBranchAfterMerge,
  labels,
  inlineConfirm,
  onSetDraft,
  onMarkReady,
  onMergeNow,
  onToggleAutoMerge,
  onUpdateBranch,
  onChangeBaseBranch,
  onSelectMergeMethod,
  onDeleteBranchChange,
}: PullRequestActionsMenuOpenSectionProps) {
  const handleMergeNowClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    inlineConfirm.trigger('merge', event.currentTarget, () => {
      onMergeNow?.();
    });
  });

  const handleEnableAutoMergeClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    inlineConfirm.trigger('enable-auto-merge', event.currentTarget, () => {
      onToggleAutoMerge();
    });
  });

  const handleDisarm = usePersistCallback(() => {
    inlineConfirm.disarm();
  });

  const mergeArmed = inlineConfirm.isArmed('merge');
  const autoMergeArmed = inlineConfirm.isArmed('enable-auto-merge');
  const draftLabel = isDraft ? labels.markReady : labels.convertToDraft;
  const mergeNowLabel = mergeArmed
    ? (labels.confirmMerge ?? 'Confirm merge?')
    : (labels.mergeNow ?? 'Merge now');
  const enableAutoLabel = autoMergeArmed
    ? (labels.confirmAutoMerge ?? 'Confirm auto-merge?')
    : labels.enableAutoMerge;

  return (
    <>
      <MenuItem disabled={busy} onClick={isDraft ? onMarkReady : onSetDraft}>
        {isDraft ? (
          <GitPullRequestArrow aria-hidden className="size-3.5" />
        ) : (
          <GitPullRequestDraft aria-hidden className="size-3.5" />
        )}
        <span>{draftLabel}</span>
      </MenuItem>
      {showMergeNow && onMergeNow ? (
        <MenuItem
          ref={inlineConfirm.getRef('merge')}
          closeOnClick={mergeArmed}
          disabled={busy}
          onClick={handleMergeNowClick}
          onBlur={handleDisarm}
        >
          <GitMerge aria-hidden className="size-3.5" />
          <span>{mergeNowLabel}</span>
        </MenuItem>
      ) : null}
      {allowAutoMerge && autoMergeEnabled ? (
        <MenuItem disabled={busy} onClick={onToggleAutoMerge}>
          <GitMerge aria-hidden className="size-3.5" />
          <span>{labels.disableAutoMerge}</span>
        </MenuItem>
      ) : null}
      {allowAutoMerge && !autoMergeEnabled ? (
        <MenuItem
          ref={inlineConfirm.getRef('enable-auto-merge')}
          closeOnClick={autoMergeArmed}
          disabled={busy}
          onClick={handleEnableAutoMergeClick}
          onBlur={handleDisarm}
        >
          <GitMerge aria-hidden className="size-3.5" />
          <span>{enableAutoLabel}</span>
        </MenuItem>
      ) : null}
      {showUpdateBranch ? (
        <MenuItem disabled={busy} onClick={onUpdateBranch}>
          <GitBranch aria-hidden className="size-3.5" />
          <span>{labels.updateBranch}</span>
        </MenuItem>
      ) : null}
      {onChangeBaseBranch ? (
        <MenuItem disabled={busy} onClick={onChangeBaseBranch}>
          <GitBranch aria-hidden className="size-3.5" />
          <span>{labels.changeBaseBranch ?? 'Change base branch…'}</span>
        </MenuItem>
      ) : null}
      {showMergeOptions && onSelectMergeMethod ? (
        <PullRequestActionsMenuMergeSection
          selectedMergeMethod={selectedMergeMethod}
          deleteBranchAfterMerge={deleteBranchAfterMerge}
          busy={busy}
          labels={labels}
          onSelectMergeMethod={onSelectMergeMethod}
          onDeleteBranchChange={onDeleteBranchChange}
        />
      ) : null}
      <MenuSeparator />
    </>
  );
});
