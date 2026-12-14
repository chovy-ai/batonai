import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Copy, TriangleAlert } from '../../icons';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import { DialogClose } from '../dialog/dialog-close';
import { DialogFooter } from '../dialog/dialog-footer';
import { DialogHeader } from '../dialog/dialog-header';
import { DialogPanel } from '../dialog/dialog-panel';
import { DialogPopup } from '../dialog/dialog-popup';
import { DialogTitle } from '../dialog/dialog-title';
import { Spinner } from '../spinner/spinner';

export interface PullRequestJobLogDialogProps {
  readonly open: boolean;
  readonly jobName: string;
  readonly content?: string;
  readonly truncated?: boolean;
  readonly loading?: boolean;
  readonly loadingLabel: string;
  readonly truncatedLabel: string;
  readonly copyLabel: string;
  readonly closeLabel: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCopy?: (text: string) => void;
}

export const PullRequestJobLogDialog = memo(function PullRequestJobLogDialog({
  open,
  jobName,
  content = '',
  truncated = false,
  loading = false,
  loadingLabel,
  truncatedLabel,
  copyLabel,
  closeLabel,
  onOpenChange,
  onCopy,
}: PullRequestJobLogDialogProps) {
  const handleCopy = usePersistCallback(() => {
    if (content) {
      onCopy?.(content);
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="truncate font-mono text-sm">{jobName}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-2">
          {truncated ? (
            <div className="flex items-center gap-1.5 rounded-md border border-border bg-warning-surface px-2.5 py-1.5 text-xs text-warning-foreground">
              <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
              <span>{truncatedLabel}</span>
            </div>
          ) : null}
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
              <Spinner className="size-4" />
              <span>{loadingLabel}</span>
            </div>
          ) : (
            <pre className="max-h-96 overflow-auto rounded-md border border-border bg-code p-3 font-mono text-xs leading-relaxed text-foreground whitespace-pre-wrap break-all">
              {content}
            </pre>
          )}
        </DialogPanel>
        <DialogFooter>
          {content && onCopy ? (
            <Button size="sm" variant="outline" onClick={handleCopy}>
              <Copy aria-hidden className="size-3.5" />
              <span>{copyLabel}</span>
            </Button>
          ) : null}
          <DialogClose render={<Button size="sm" variant="default" />}>{closeLabel}</DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
});
