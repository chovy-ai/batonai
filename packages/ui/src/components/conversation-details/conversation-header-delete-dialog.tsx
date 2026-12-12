import { memo } from 'react';
import { AlertDialog } from '../alert-dialog/alert-dialog';
import { AlertDialogClose } from '../alert-dialog/alert-dialog-close';
import { AlertDialogDescription } from '../alert-dialog/alert-dialog-description';
import { AlertDialogFooter } from '../alert-dialog/alert-dialog-footer';
import { AlertDialogHeader } from '../alert-dialog/alert-dialog-header';
import { AlertDialogPopup } from '../alert-dialog/alert-dialog-popup';
import { AlertDialogTitle } from '../alert-dialog/alert-dialog-title';
import { Button } from '../button/button';
import type { ConversationHeaderMenuLabels } from './conversation-header-types';

export interface ConversationHeaderDeleteDialogProps {
  readonly open: boolean;
  readonly labels: ConversationHeaderMenuLabels;
  readonly onOpenChange: (open: boolean) => void;
  readonly onConfirm: () => void;
}

export const ConversationHeaderDeleteDialog = memo(function ConversationHeaderDeleteDialog({
  open,
  labels,
  onOpenChange,
  onConfirm,
}: ConversationHeaderDeleteDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>{labels.deleteConfirmTitle ?? 'Delete conversation?'}</AlertDialogTitle>
          <AlertDialogDescription className="whitespace-pre-line">
            {labels.deleteConfirmDescription ??
              'This permanently removes the conversation and its local history.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" />}>
            {labels.cancel ?? 'Cancel'}
          </AlertDialogClose>
          <Button variant="destructive" onClick={onConfirm}>
            {labels.delete ?? 'Delete'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
});
