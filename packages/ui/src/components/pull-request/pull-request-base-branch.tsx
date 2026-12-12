import { type ChangeEvent, type KeyboardEvent, memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowRight, Check, Pencil, X } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { PullRequestCopyableCode } from './pull-request-copyable-code';

export interface PullRequestBaseBranchProps {
  readonly headBranch: string;
  readonly baseBranch: string;
  readonly editable?: boolean;
  readonly busy?: boolean;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly editLabel: string;
  readonly saveLabel: string;
  readonly cancelLabel: string;
  readonly onSaveBaseBranch: (nextBase: string) => Promise<boolean> | boolean;
}

export const PullRequestBaseBranch = memo(function PullRequestBaseBranch({
  headBranch,
  baseBranch,
  editable = true,
  busy = false,
  copyLabel,
  copiedLabel,
  editLabel,
  saveLabel,
  cancelLabel,
  onSaveBaseBranch,
}: PullRequestBaseBranchProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(baseBranch);

  useEffect(() => {
    setDraft(baseBranch);
    setEditing(false);
  }, [baseBranch]);

  const handleStartEdit = usePersistCallback(() => {
    setDraft(baseBranch);
    setEditing(true);
  });

  const handleCancel = usePersistCallback(() => {
    setDraft(baseBranch);
    setEditing(false);
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.currentTarget.value);
  });

  const handleSubmit = usePersistCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === baseBranch) {
      setEditing(false);
      return;
    }
    const ok = await onSaveBaseBranch(trimmed);
    if (ok !== false) {
      setEditing(false);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleSubmit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      handleCancel();
    }
  });

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <PullRequestCopyableCode value={headBranch} copyLabel={copyLabel} copiedLabel={copiedLabel} />
      <ArrowRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />
      {editing ? (
        <span className="inline-flex items-center gap-1">
          <Input
            value={draft}
            disabled={busy}
            autoFocus
            aria-label={editLabel}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className="h-6 w-36 font-mono text-xs"
          />
          <Button
            size="icon-xs"
            variant="default"
            aria-label={saveLabel}
            disabled={busy || draft.trim().length === 0}
            onClick={handleSubmit}
          >
            <Check aria-hidden className="size-3" />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={cancelLabel}
            disabled={busy}
            onClick={handleCancel}
          >
            <X aria-hidden className="size-3" />
          </Button>
        </span>
      ) : (
        <span className="inline-flex items-center gap-0.5">
          <PullRequestCopyableCode
            value={baseBranch}
            copyLabel={copyLabel}
            copiedLabel={copiedLabel}
          />
          {editable ? (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={editLabel}
              disabled={busy}
              onClick={handleStartEdit}
            >
              <Pencil aria-hidden className="size-3" />
            </Button>
          ) : null}
        </span>
      )}
    </div>
  );
});
