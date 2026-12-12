import { type ChangeEvent, type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, ChevronRight, GitBranch, Plus, Search } from '../../icons';
import { Button } from '../button/button';

export interface ComposerBranchOption {
  readonly name: string;
  readonly updatedLabel?: string;
  readonly worktree?: boolean;
  readonly disabled?: boolean;
}

/** Controlled Git context picker. The caller owns repository reads and mutations. */
export interface ComposerBranchMenuProps {
  readonly value?: string;
  readonly query: string;
  readonly branches: readonly ComposerBranchOption[];
  readonly baseBranch: string;
  readonly hasMore?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly disabled?: boolean;
  readonly onQueryChange: (query: string) => void;
  readonly onSelect: (name: string) => void;
  readonly onLoadMore?: () => void;
  readonly onCreateWorktree: () => void;
}

export const ComposerBranchMenu = memo(function ComposerBranchMenu({
  value,
  query,
  branches,
  baseBranch,
  hasMore,
  loading,
  error,
  disabled,
  onQueryChange,
  onSelect,
  onLoadMore,
  onCreateWorktree,
}: ComposerBranchMenuProps) {
  const t = useTranslator(uiMessages);
  const changeQuery = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    onQueryChange(event.currentTarget.value),
  );
  const selectBranch = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const name = event.currentTarget.dataset.branch;
    if (name !== undefined) {
      onSelect(name);
    }
  });
  return (
    <div
      data-slot="composer-branch-menu"
      className="baton-conversation-chrome w-(--baton-width-branch-menu) max-w-(--radix-popover-content-available-width)"
    >
      <div className="relative flex h-9.5 items-center gap-1.75 px-3.25 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:ring-shadow-divider">
        <Search size={15} aria-hidden="true" className="text-muted-foreground" />
        <input
          aria-label={t('composerBranchSearch')}
          placeholder={t('composerBranchSearch')}
          value={query}
          onChange={changeQuery}
          disabled={disabled}
          className="min-w-0 flex-1 bg-transparent text-label outline-none focus:outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div className="baton-scrollbar max-h-56 overflow-y-auto pt-1.5 pr-2.5 pb-0 pl-1.5 [&>button]:h-8">
        {error ? (
          <p role="alert" className="px-2 py-2 text-caption text-destructive">
            {error}
          </p>
        ) : loading ? (
          <p role="status" className="px-2 py-2 text-caption text-muted-foreground">
            {t('loading')}
          </p>
        ) : (
          <div
            role="listbox"
            aria-label={t('composerBranches')}
            className="grid [&>button]:h-8 [&>button]:justify-start [&>button]:gap-1.75 [&>button]:px-1.75 [&>button[aria-selected=true]]:mb-1 [&>button[aria-selected=true]]:h-8.5 [&>button[aria-selected=true]]:pr-1"
          >
            {branches.map((branch) => (
              <Button
                key={branch.name}
                data-branch={branch.name}
                role="option"
                aria-selected={branch.name === value}
                disabled={disabled || branch.disabled}
                variant={branch.name === value ? 'selected' : 'ghost'}
                size="sm"
                onClick={selectBranch}
              >
                <GitBranch
                  size={14}
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground [[aria-selected=true]_&]:h-3.75 [[aria-selected=true]_&]:w-3.75 [[aria-selected=true]_&]:-mr-px [[aria-selected=true]_&]:text-foreground"
                />
                <span className="min-w-0 flex-1 -translate-y-[0.5px] truncate text-start font-mono text-stream-action font-normal [[aria-selected=true]_&]:font-medium [[aria-selected=true]_&]:translate-y-[0.5px]">
                  {branch.name}
                </span>
                {branch.worktree ? (
                  <span className="mr-px flex h-5 w-15.5 shrink-0 items-center justify-center -translate-y-px rounded-sm bg-project-badge-5 text-micro font-medium text-project-badge-5-foreground">
                    Worktree
                  </span>
                ) : (
                  <span className="-translate-y-[0.5px] font-mono text-stream-timestamp font-normal text-muted-foreground/78 translate-x-px">
                    {branch.updatedLabel}
                  </span>
                )}
                {branch.name === value && (
                  <Check size={14} aria-hidden="true" className="size-3.5" />
                )}
              </Button>
            ))}
            {branches.length === 0 && (
              <p className="px-2 py-2 text-caption text-muted-foreground">
                {t('noMatchingResults')}
              </p>
            )}
          </div>
        )}
        {hasMore && (
          <Button variant="ghost" size="sm" disabled={disabled || loading} onClick={onLoadMore}>
            <span className="flex h-7 items-center text-stream-action font-normal text-muted-foreground">
              {t('composerLoadMoreBranches')}
            </span>
          </Button>
        )}
      </div>
      <div className="relative h-10 p-1 before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider [&>button]:h-8 [&>button]:w-full [&>button]:justify-start [&>button]:gap-1.75 [&>button]:pl-2.25 [&>button]:pr-2">
        <Button variant="ghost" size="sm" disabled={disabled || loading} onClick={onCreateWorktree}>
          <Plus size={15} aria-hidden="true" className="size-3.75 text-muted-foreground" />
          <span className="-translate-y-[0.5px] flex-1 text-start text-label font-medium">
            {t('composerNewWorktree', { branch: baseBranch })}
          </span>
          <ChevronRight size={14} aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </Button>
      </div>
    </div>
  );
});
