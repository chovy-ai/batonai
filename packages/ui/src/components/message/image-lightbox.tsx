import { memo } from 'react';
import { ChevronLeft, ChevronRight } from '../../icons';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import { DialogPopup } from '../dialog/dialog-popup';
import { ImageLightboxToolbar } from './image-lightbox-toolbar';
import { useImageLightboxState } from './use-image-lightbox-state';
import { ZoomableImage } from './zoomable-image';

export interface ImageLightboxItem {
  readonly src: string;
  readonly alt?: string;
  readonly name?: string;
}

export interface ImageLightboxProps {
  readonly src?: string;
  readonly alt?: string;
  readonly images?: readonly ImageLightboxItem[];
  readonly initialIndex?: number;
  readonly onClose: () => void;
}

export const ImageLightbox = memo(function ImageLightbox({
  src,
  alt,
  images,
  initialIndex = 0,
  onClose,
}: ImageLightboxProps) {
  const state = useImageLightboxState({ src, alt, images, initialIndex, onClose });

  return (
    <Dialog open={state.isOpen} onOpenChange={state.handleOpenChange}>
      <DialogPopup
        variant="media"
        showCloseButton={false}
        onKeyDown={state.handleKeyDown}
        onPointerDown={state.handlePopupPointerDown}
        onPointerUp={state.handlePopupPointerUp}
        onClick={state.handlePopupClick}
        className="relative flex max-h-[94vh] max-w-[96vw] flex-col items-center justify-center gap-2 p-4 outline-none"
      >
        <ImageLightboxToolbar
          zoomLevel={state.zoomLevel}
          onZoomOut={state.handleZoomOut}
          onZoomIn={state.handleZoomIn}
          onDownload={state.handleDownload}
          onClose={state.closeAndRestoreFocus}
        />
        {state.hasMultiple ? (
          <>
            <Button
              variant="media-navigation"
              size="icon-sm-pill"
              aria-label="Previous image"
              onClick={state.handlePrev}
              className="left-4"
            >
              <ChevronLeft className="size-5" />
            </Button>
            <Button
              variant="media-navigation"
              size="icon-sm-pill"
              aria-label="Next image"
              onClick={state.handleNext}
              className="right-4"
            >
              <ChevronRight className="size-5" />
            </Button>
          </>
        ) : null}
        {state.activeItem ? (
          state.isFailed ? (
            <div
              role="status"
              data-slot="image-lightbox-error"
              className="flex min-h-40 w-80 max-w-full flex-col items-center justify-center rounded-xl border border-border/70 bg-background/95 px-6 py-8 text-center text-sm text-muted-foreground shadow-2xl"
            >
              <p>This image could not be loaded.</p>
            </div>
          ) : (
            <ZoomableImage
              ref={state.zoomRef}
              src={state.activeItem.src}
              alt={state.activeItem.alt ?? state.activeItem.name ?? ''}
              onZoomChange={state.setZoomLevel}
              onError={state.handleImageError}
            />
          )
        ) : null}
        {state.activeItem ? (
          <div className="mt-1 flex max-w-full items-center justify-center gap-1.5 text-xs text-on-solid/80">
            <span className="max-w-72 truncate" aria-live="polite" aria-atomic="true">
              {state.activeItem.name || state.activeItem.alt || 'Image'}
              {state.hasMultiple ? ` (${state.activeIndex + 1}/${state.gallery.length})` : ''}
            </span>
            {state.zoomLevel > 1 ? (
              <span className="font-mono tabular-nums opacity-80">
                {Math.round(state.zoomLevel * 100)}%
              </span>
            ) : null}
          </div>
        ) : null}
      </DialogPopup>
    </Dialog>
  );
});
