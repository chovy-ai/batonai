import { type ChangeEvent, type KeyboardEvent, memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import { DialogDescription } from '../dialog/dialog-description';
import { DialogFooter } from '../dialog/dialog-footer';
import { DialogHeader } from '../dialog/dialog-header';
import { DialogPanel } from '../dialog/dialog-panel';
import { DialogPopup } from '../dialog/dialog-popup';
import { DialogTitle } from '../dialog/dialog-title';
import { Input } from '../input/input';

export interface PullRequestBaseBranchDialogLabels {
  readonly title: string;
  readonly description: string;
  readonly inputLabel: string;
  readonly save: string;
  readonly cancel: string;
}

export interface PullRequestBaseBranchDialogProps {
  readonly open: boolean;
  readonly baseBranch: string;
  readonly busy?: boolean;
  readonly labels: PullRequestBaseBranchDialogLabels;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSave: (nextBaseBranch: string) => Promise<boolean> | boolean;
}

export const PullRequestBaseBranchDialog = memo(function PullRequestBaseBranchDialog({
  open,
  baseBranch,
  busy = false,
  labels,
  onOpenChange,
  onSave,
}: PullRequestBaseBranchDialogProps) {
  const [draft, setDraft] = useState(baseBranch);

  useEffect(() => {
    if (open) {
      setDraft(baseBranch);
    }
  }, [open, baseBranch]);

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.currentTarget.value);
  });

  const handleClose = usePersistCallback(() => {
    onOpenChange(false);
  });

  const handleSave = usePersistCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === baseBranch) {
      onOpenChange(false);
      return;
    }
    const ok = await onSave(trimmed);
    if (ok !== false) {
      onOpenChange(false);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleSave();
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>{labels.description}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <Input
            autoFocus
            size="sm"
            value={draft}
            disabled={busy}
            aria-label={labels.inputLabel}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className="font-mono"
          />
        </DialogPanel>
        <DialogFooter>
          <Button size="xs" variant="ghost" disabled={busy} onClick={handleClose}>
            {labels.cancel}
          </Button>
          <Button
            size="xs"
            variant="default"
            disabled={busy || draft.trim().length === 0 || draft.trim() === baseBranch}
            onClick={handleSave}
          >
            {labels.save}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
});
