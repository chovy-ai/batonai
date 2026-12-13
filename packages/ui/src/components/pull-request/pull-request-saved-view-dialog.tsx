import { type ChangeEvent, type FormEvent, memo, useId } from 'react';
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
import { Label } from '../label/label';

export const SAVED_VIEW_NAME_MAX_LENGTH = 60;

export interface PullRequestSavedViewDialogLabels {
  readonly saveTitle: string;
  readonly renameTitle: string;
  readonly description: string;
  readonly nameLabel: string;
  readonly namePlaceholder: string;
  readonly cancel: string;
  readonly save: string;
}

export interface PullRequestSavedViewDialogProps {
  readonly open: boolean;
  readonly mode: 'create' | 'rename';
  readonly name: string;
  readonly error?: string | null;
  readonly labels: PullRequestSavedViewDialogLabels;
  readonly onNameChange: (name: string) => void;
  readonly onClose: () => void;
  readonly onSubmit: () => void;
}

export const PullRequestSavedViewDialog = memo(function PullRequestSavedViewDialog({
  open,
  mode,
  name,
  error,
  labels,
  onNameChange,
  onClose,
  onSubmit,
}: PullRequestSavedViewDialogProps) {
  const inputId = useId();
  const errorId = useId();

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      onClose();
    }
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onNameChange(event.currentTarget.value);
  });

  const handleSubmit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!error) {
      onSubmit();
    }
  });

  const showError = Boolean(error && name.length > 0);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogPopup>
        <form className="flex min-h-0 flex-col" onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{mode === 'rename' ? labels.renameTitle : labels.saveTitle}</DialogTitle>
            <DialogDescription>{labels.description}</DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-2">
              <Label htmlFor={inputId}>{labels.nameLabel}</Label>
              <Input
                id={inputId}
                autoFocus
                value={name}
                maxLength={SAVED_VIEW_NAME_MAX_LENGTH}
                placeholder={labels.namePlaceholder}
                aria-invalid={showError}
                aria-describedby={showError ? errorId : undefined}
                onChange={handleChange}
              />
              {showError ? (
                <p id={errorId} className="text-sm text-destructive-foreground">
                  {error}
                </p>
              ) : null}
            </div>
          </DialogPanel>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              {labels.cancel}
            </Button>
            <Button type="submit" disabled={Boolean(error) || name.trim().length === 0}>
              {labels.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
});
