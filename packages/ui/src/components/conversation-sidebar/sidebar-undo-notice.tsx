import { memo } from 'react';
import { Undo2 } from '../../icons';
import { cn } from '../../lib/cn';
import { InlineButton } from '../button/inline-button';

export interface SidebarUndoNoticeProps {
  readonly summary?: string;
  readonly undoLabel: string;
  readonly onUndo: () => void;
  readonly className?: string;
}

export const SidebarUndoNotice = memo(function SidebarUndoNotice({
  summary,
  undoLabel,
  onUndo,
  className,
}: SidebarUndoNoticeProps) {
  if (!summary) {
    return null;
  }

  return (
    <div
      data-slot="sidebar-undo-notice"
      role="status"
      aria-live="polite"
      className={cn(
        'flex h-6 min-w-0 flex-1 items-center justify-end gap-1.5 overflow-hidden text-2xs whitespace-nowrap text-sidebar-muted-foreground transition-opacity duration-200 ease-out',
        className,
      )}
    >
      <span className="truncate">{summary}</span>
      <InlineButton onClick={onUndo} className="inline-flex shrink-0 items-center gap-1 text-2xs">
        <Undo2 className="size-3 shrink-0" aria-hidden />
        <span>{undoLabel}</span>
      </InlineButton>
    </div>
  );
});
