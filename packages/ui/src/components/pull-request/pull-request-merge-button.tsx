import { memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, GitMerge } from '../../icons';
import { Button } from '../button/button';
import { Group } from '../group/group';
import { Menu } from '../menu/menu';
import { MenuCheckboxItem } from '../menu/menu-checkbox-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuRadioItemIndicator } from '../menu/menu-radio-item-indicator';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';

export type PullRequestMergeMethodKind = 'merge' | 'squash' | 'rebase';

export interface PullRequestMergeButtonLabels {
  readonly merge: string;
  readonly confirm: string;
  readonly methodMerge: string;
  readonly methodSquash: string;
  readonly methodRebase: string;
  readonly deleteBranchAfterMerge: string;
  readonly optionsAriaLabel: string;
}

export interface PullRequestMergeButtonProps {
  readonly prKey: string;
  readonly canMerge: boolean;
  readonly busy?: boolean;
  readonly defaultMethod?: PullRequestMergeMethodKind;
  readonly allowMergeCommit?: boolean;
  readonly allowSquashMerge?: boolean;
  readonly allowRebaseMerge?: boolean;
  readonly labels: PullRequestMergeButtonLabels;
  readonly onMerge: (
    method: PullRequestMergeMethodKind,
    deleteBranch: boolean,
  ) => Promise<boolean> | boolean;
}

export const PullRequestMergeButton = memo(function PullRequestMergeButton({
  prKey,
  canMerge,
  busy = false,
  defaultMethod = 'squash',
  allowMergeCommit = true,
  allowSquashMerge = true,
  allowRebaseMerge = true,
  labels,
  onMerge,
}: PullRequestMergeButtonProps) {
  const [method, setMethod] = useState<PullRequestMergeMethodKind>(defaultMethod);
  const [deleteBranch, setDeleteBranch] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!prKey) {
      return;
    }
    setMethod(defaultMethod);
    setDeleteBranch(false);
    setConfirming(false);
  }, [prKey, defaultMethod]);

  const handlePrimaryClick = usePersistCallback(async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    await onMerge(method, deleteBranch);
  });

  const handleBlur = usePersistCallback(() => {
    setConfirming(false);
  });

  const handleMethodChange = usePersistCallback((next: unknown) => {
    if (next === 'merge' || next === 'squash' || next === 'rebase') {
      setMethod(next);
      setConfirming(false);
    }
  });

  const handleDeleteBranchChange = usePersistCallback((checked: boolean) => {
    setDeleteBranch(checked);
  });

  const methodOptions = [
    { value: 'squash' as const, label: labels.methodSquash, enabled: allowSquashMerge },
    { value: 'merge' as const, label: labels.methodMerge, enabled: allowMergeCommit },
    { value: 'rebase' as const, label: labels.methodRebase, enabled: allowRebaseMerge },
  ].filter((opt) => opt.enabled);

  return (
    <Group>
      <Button
        size="xs"
        variant={confirming ? 'destructive' : 'default'}
        disabled={!canMerge || busy}
        onClick={handlePrimaryClick}
        onBlur={handleBlur}
      >
        <GitMerge aria-hidden className="size-3.5" />
        <span>{confirming ? labels.confirm : labels.merge}</span>
      </Button>
      <Menu>
        <MenuTrigger
          disabled={!canMerge || busy}
          render={
            <Button
              size="icon-xs"
              variant={confirming ? 'destructive' : 'default'}
              aria-label={labels.optionsAriaLabel}
            />
          }
        >
          <ChevronDown aria-hidden className="size-3.5" />
        </MenuTrigger>
        <MenuPopup align="end" side="bottom">
          <MenuRadioGroup value={method} onValueChange={handleMethodChange}>
            {methodOptions.map((opt) => (
              <MenuRadioItem key={opt.value} value={opt.value}>
                <span className="flex min-w-0 items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  <MenuRadioItemIndicator />
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          <MenuSeparator />
          <MenuCheckboxItem checked={deleteBranch} onCheckedChange={handleDeleteBranchChange}>
            {labels.deleteBranchAfterMerge}
          </MenuCheckboxItem>
        </MenuPopup>
      </Menu>
    </Group>
  );
});
