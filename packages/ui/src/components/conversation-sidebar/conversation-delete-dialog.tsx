import { memo } from 'react';
import { AlertDialog } from '../alert-dialog/alert-dialog';
import { AlertDialogClose } from '../alert-dialog/alert-dialog-close';
import { AlertDialogDescription } from '../alert-dialog/alert-dialog-description';
import { AlertDialogFooter } from '../alert-dialog/alert-dialog-footer';
import { AlertDialogHeader } from '../alert-dialog/alert-dialog-header';
import { AlertDialogPopup } from '../alert-dialog/alert-dialog-popup';
import { AlertDialogTitle } from '../alert-dialog/alert-dialog-title';
import { Button } from '../button/button';

export interface ConversationDeleteDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onConfirm: () => void;
}

export const ConversationDeleteDialog = memo(function ConversationDeleteDialog({
  open,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onOpenChange,
  onConfirm,
}: ConversationDeleteDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose
            render={
              <Button variant="outline" size="sm">
                {cancelLabel}
              </Button>
            }
          />
          <Button variant="destructive" size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
});
