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

function hasFilePayload(event: DragEvent<HTMLElement>): boolean {
  const types = event.dataTransfer?.types;
  return Boolean(types && Array.from(types).includes('Files'));
}

export const ComposerShell = memo(function ComposerShell(props: ComposerShellProps) {
  const { onDropFiles, dragActive = false, className } = props;
  const [draggingOver, setDraggingOver] = useState(false);
  const dragDepthRef = useRef(0);

  const handleDragEnter = usePersistCallback((event: DragEvent<HTMLElement>) => {
    if (!onDropFiles || !hasFilePayload(event)) {
      return;
    }
    event.preventDefault();
    dragDepthRef.current += 1;
    setDraggingOver(true);
  });
  const handleDragOver = usePersistCallback((event: DragEvent<HTMLElement>) => {
    if (!onDropFiles || !hasFilePayload(event)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  const handleDragLeave = usePersistCallback((event: DragEvent<HTMLElement>) => {
    if (!onDropFiles || !hasFilePayload(event)) {
      return;
    }
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDraggingOver(false);
    }
  });
  const handleDrop = usePersistCallback((event: DragEvent<HTMLElement>) => {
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
  const hasContextRow = Boolean(props.contextStrip || props.cwd);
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
      {props.attachedDrawers}
      {props.editBanner ? (
        <ComposerBanner
          variant="info"
          icon={<Pencil className="size-3.5" aria-hidden />}
          label={props.editBanner.label}
          actions={
            <Button variant="ghost" size="xs" onClick={props.editBanner.onCancel}>
              {props.editBanner.cancelLabel}
            </Button>
          }
        />
      ) : null}
      {props.quoteBanner ? (
        <ComposerBanner
          variant="default"
          icon={<Reply className="size-3.5" aria-hidden />}
          label={props.quoteBanner.text}
          contentTooltip={props.quoteBanner.text}
          dismissLabel={props.quoteBanner.clearLabel}
          onDismiss={props.quoteBanner.onClear}
        />
      ) : null}
      {props.banner ? <ComposerBanner variant="default">{props.banner}</ComposerBanner> : null}
      {props.dockedInteraction ? (
        <ComposerBannerAttachment>
          <ComposerBannerSurface className="min-w-0 after:block after:h-(--baton-composer-attachment-overlap)">
            {props.dockedInteraction}
          </ComposerBannerSurface>
        </ComposerBannerAttachment>
      ) : null}
      {props.triggerMenu}

      <fieldset
        data-slot="composer-main-surface"
        data-drag-over={isDragHighlighted || undefined}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'relative z-10 m-0 flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border-0 p-0 shadow-composer transition-[background-color] duration-200 dark:shadow-none',
          'bg-(--baton-composer-glass-surface)/(--baton-glass-opacity) backdrop-blur-(--baton-glass-blur) backdrop-saturate-(--baton-glass-saturation)',
          'not-supports-[((backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px)))]:bg-(--baton-composer-glass-surface)',
          COMPOSER_SURFACE_OUTLINE_CLASS,
          isDragHighlighted && 'bg-accent/45 ring-1 ring-inset ring-primary/70',
        )}
      >
        {props.attachments}
        {props.editor}
        <div
          data-slot="composer-footer"
          className="flex min-w-0 flex-nowrap items-center overflow-visible px-2 pb-2"
        >
          {props.leadingActions ? (
            <div className="me-2 flex shrink-0 items-center gap-1">{props.leadingActions}</div>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-2">
            {props.trailingActions ? (
              <div className="relative flex min-w-0 flex-1 items-center justify-end gap-0.5">
                {props.trailingActions}
              </div>
            ) : null}
            {props.primaryActions ? <ComposerPrimaryActions {...props.primaryActions} /> : null}
          </div>
        </div>
      </fieldset>

      {props.contextStrip ? (
        <div
          data-slot="composer-context-strip"
          className="group/composer-context surface-glass relative flex w-full items-center gap-1 overflow-x-clip px-2 pt-2 text-xs font-normal text-foreground/70 dark:text-muted-foreground"
        >
          {props.contextStrip}
        </div>
      ) : props.cwd ? (
        <div
          data-slot="composer-context-strip"
          className="group/composer-context surface-glass relative flex w-full items-center gap-1.5 overflow-x-clip px-2 pt-2 text-xs font-normal text-foreground/70 dark:text-muted-foreground"
        >
          <Folder className="size-3 shrink-0 opacity-75" aria-hidden />
          <span className="truncate font-mono">{props.cwd}</span>
        </div>
      ) : null}
    </div>
  );
});
