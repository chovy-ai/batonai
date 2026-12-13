import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { GitMerge } from '../../icons';
import { MenuCheckboxItem } from '../menu/menu-checkbox-item';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuSeparator } from '../menu/menu-separator';
import type { PullRequestActionsMenuLabels } from './pull-request-actions-menu-types';
import type { PullRequestMergeMethodKind } from './pull-request-merge-button';

export interface PullRequestActionsMenuMergeSectionProps {
  readonly selectedMergeMethod: PullRequestMergeMethodKind;
  readonly deleteBranchAfterMerge: boolean;
  readonly busy: boolean;
  readonly labels: PullRequestActionsMenuLabels;
  readonly onSelectMergeMethod: (method: PullRequestMergeMethodKind) => void;
  readonly onDeleteBranchChange?: (checked: boolean) => void;
}

export const PullRequestActionsMenuMergeSection = memo(function PullRequestActionsMenuMergeSection({
  selectedMergeMethod,
  deleteBranchAfterMerge,
  busy,
  labels,
  onSelectMergeMethod,
  onDeleteBranchChange,
}: PullRequestActionsMenuMergeSectionProps) {
  const handleMethodChange = usePersistCallback((value: unknown) => {
    if (value === 'squash' || value === 'merge' || value === 'rebase') {
      onSelectMergeMethod(value);
    }
  });

  return (
    <>
      <MenuSeparator />
      <MenuRadioGroup value={selectedMergeMethod} onValueChange={handleMethodChange}>
        <MenuRadioItem value="squash" disabled={busy} closeOnClick>
          <span className="flex min-w-0 items-center gap-2">
            <GitMerge aria-hidden className="size-3.5" />
            <span>{labels.methodSquash ?? 'Squash and merge'}</span>
          </span>
        </MenuRadioItem>
        <MenuRadioItem value="merge" disabled={busy} closeOnClick>
          <span className="flex min-w-0 items-center gap-2">
            <GitMerge aria-hidden className="size-3.5" />
            <span>{labels.methodMerge ?? 'Create a merge commit'}</span>
          </span>
        </MenuRadioItem>
        <MenuRadioItem value="rebase" disabled={busy} closeOnClick>
          <span className="flex min-w-0 items-center gap-2">
            <GitMerge aria-hidden className="size-3.5" />
            <span>{labels.methodRebase ?? 'Rebase and merge'}</span>
          </span>
        </MenuRadioItem>
      </MenuRadioGroup>
      {onDeleteBranchChange ? (
        <MenuCheckboxItem
          variant="icon"
          checked={deleteBranchAfterMerge}
          disabled={busy}
          closeOnClick={false}
          onCheckedChange={onDeleteBranchChange}
        >
          {labels.deleteBranchAfterMerge ?? 'Delete branch after merge'}
        </MenuCheckboxItem>
      ) : null}
    </>
  );
});
