import { type DragEvent, memo, type ReactNode, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Folder, Pencil, Reply } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { ComposerBanner } from './composer-banner';
import { ComposerBannerAttachment } from './composer-banner-attachment';
import { COMPOSER_SURFACE_OUTLINE_CLASS } from './composer-banner-styles';
import { ComposerBannerSurface } from './composer-banner-surface';
import {
  ComposerPrimaryActions,
  type ComposerPrimaryActionsProps,
} from './composer-primary-actions';

export interface ComposerQuoteBannerProps {
  readonly text: string;
  readonly clearLabel: string;
  readonly onClear: () => void;
}

export interface ComposerEditBannerProps {
  readonly label: string;
  readonly cancelLabel: string;
  readonly onCancel: () => void;
}

export interface ComposerShellProps {
  readonly banner?: ReactNode;
  readonly dockedInteraction?: ReactNode;
  readonly attachedDrawers?: ReactNode;
  readonly quoteBanner?: ComposerQuoteBannerProps;
  readonly editBanner?: ComposerEditBannerProps;
  readonly triggerMenu?: ReactNode;
  readonly attachments?: ReactNode;
  readonly editor: ReactNode;
  readonly leadingActions?: ReactNode;
  readonly trailingActions?: ReactNode;
  readonly primaryActions?: ComposerPrimaryActionsProps;
  readonly contextStrip?: ReactNode;
  readonly cwd?: string;
  readonly dragActive?: boolean;
  readonly onDropFiles?: (files: readonly File[]) => void;
  readonly className?: string;
}

function hasFilePayload(event: DragEvent<HTMLDivElement>): boolean {
  const types = event.dataTransfer?.types;
  return Boolean(types && Array.from(types).includes('Files'));
}

export const ComposerShell = memo(function ComposerShell({
  banner,
  dockedInteraction,
  attachedDrawers,
  quoteBanner,
  editBanner,
  triggerMenu,
  attachments,
  editor,
  leadingActions,
  trailingActions,
  primaryActions,
  contextStrip,
  cwd,
  dragActive = false,
  onDropFiles,
  className,
}: ComposerShellProps) {
  const [draggingOver, setDraggingOver] = useState(false);
  const dragDepthRef = useRef(0);

  const handleDragEnter = usePersistCallback((event: DragEvent<HTMLDivElement>) => {
    if (!onDropFiles || !hasFilePayload(event)) {
      return;
    }
    event.preventDefault();
    dragDepthRef.current += 1;
    setDraggingOver(true);
  });
  const handleDragOver = usePersistCallback((event: DragEvent<HTMLDivElement>) => {
    if (!onDropFiles || !hasFilePayload(event)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  const handleDragLeave = usePersistCallback((event: DragEvent<HTMLDivElement>) => {
    if (!onDropFiles || !hasFilePayload(event)) {
      return;
    }
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDraggingOver(false);
    }
  });
  const handleDrop = usePersistCallback((event: DragEvent<HTMLDivElement>) => {
    if (!onDropFiles) {
      return;
    }
    event.preventDefault();
    dragDepthRef.current = 0;
    setDraggingOver(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length > 0) {
      onDropFiles(files);
    }
  });

  const isDragHighlighted = dragActive || draggingOver;
  const hasContextRow = Boolean(contextStrip || cwd);
  const drawerClass = cn(
    '@container/composer-surface group/composer-surface relative isolate mx-auto w-full max-w-(--baton-chat-content-max-width)',
    className,
  );
  return (
    <div
      data-slot="composer-shell"
      data-context-row={hasContextRow || undefined}
      className={drawerClass}
    >
      {triggerMenu}
      {attachedDrawers}
      {editBanner ? (
        <ComposerBanner
          variant="info"
          icon={<Pencil className="size-3.5" aria-hidden />}
          label={editBanner.label}
          actions={
            <Button variant="ghost" size="xs" onClick={editBanner.onCancel}>
              {editBanner.cancelLabel}
            </Button>
          }
        />
      ) : null}
      {quoteBanner ? (
        <ComposerBanner
          variant="default"
          icon={<Reply className="size-3.5" aria-hidden />}
          label={quoteBanner.text}
          contentTooltip={quoteBanner.text}
          dismissLabel={quoteBanner.clearLabel}
          onDismiss={quoteBanner.onClear}
        />
      ) : null}
      {banner ? <ComposerBanner variant="default">{banner}</ComposerBanner> : null}
      {dockedInteraction ? (
        <ComposerBannerAttachment>
          <ComposerBannerSurface className="min-w-0 after:block after:h-(--baton-composer-attachment-overlap)">
            {dockedInteraction}
          </ComposerBannerSurface>
        </ComposerBannerAttachment>
      ) : null}

      <section
        aria-label="Composer"
        data-slot="composer-main-surface"
        data-drag-over={isDragHighlighted || undefined}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'relative z-10 flex w-full flex-col overflow-hidden rounded-2xl shadow-composer transition-colors dark:shadow-composer-dark',
          'bg-(--baton-composer-glass-surface)/(--baton-glass-opacity) backdrop-blur-(--baton-glass-blur) backdrop-saturate-(--baton-glass-saturation)',
          COMPOSER_SURFACE_OUTLINE_CLASS,
          'focus-within:after:border-input',
          isDragHighlighted && 'bg-accent/45 ring-1 ring-inset ring-primary/70',
        )}
      >
        {attachments}
        {editor}
        <div className="flex items-center justify-between gap-2 px-2.5 pt-1 pb-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1">{leadingActions}</div>
          <div className="flex shrink-0 items-center gap-1.5">
            {trailingActions}
            {primaryActions ? <ComposerPrimaryActions {...primaryActions} /> : null}
          </div>
        </div>
      </section>

      {contextStrip ? (
        <div
          data-slot="composer-context-strip"
          className="surface-glass relative flex w-full items-center justify-between gap-2 overflow-x-clip px-2 pt-2 text-xs text-muted-foreground"
        >
          {contextStrip}
        </div>
      ) : cwd ? (
        <div
          data-slot="composer-context-strip"
          className="surface-glass relative flex w-full items-center gap-1.5 overflow-x-clip px-2 pt-2 text-xs text-muted-foreground"
        >
          <Folder className="size-3.5 shrink-0 opacity-75" aria-hidden />
          <span className="truncate font-mono">{cwd}</span>
        </div>
      ) : null}
    </div>
  );
});
