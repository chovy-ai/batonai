import { type KeyboardEvent, memo, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronLeft, ChevronRight } from '../../icons';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import { DialogPopup } from '../dialog/dialog-popup';
import { ImageLightboxToolbar } from './image-lightbox-toolbar';
import { ZoomableImage, type ZoomableImageHandle } from './zoomable-image';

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

const EMPTY_IMAGES: readonly ImageLightboxItem[] = [];

export const ImageLightbox = memo(function ImageLightbox({
  src,
  alt,
  images = EMPTY_IMAGES,
  initialIndex = 0,
  onClose,
}: ImageLightboxProps) {
  const gallery = useMemo<readonly ImageLightboxItem[]>(
    () => (images.length > 0 ? images : src ? [{ src, alt, name: alt }] : EMPTY_IMAGES),
    [alt, images, src],
  );
  const isOpen = gallery.length > 0;
  const [offset, setOffset] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(1);
  const zoomRef = useRef<ZoomableImageHandle | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const lastSessionKeyRef = useRef<string>('');
  const sessionKey = `${initialIndex}:${src ?? ''}`;

  useEffect(() => {
    if (!isOpen) {
      lastSessionKeyRef.current = '';
      return;
    }
    if (lastSessionKeyRef.current !== sessionKey) {
      lastSessionKeyRef.current = sessionKey;
      setOffset(0);
      setZoomLevel(1);
    }
    if (document.activeElement instanceof HTMLElement) {
      returnFocusRef.current = document.activeElement;
    }
  }, [isOpen, sessionKey]);

  const closeAndRestoreFocus = usePersistCallback(() => {
    onClose();
    const target = returnFocusRef.current;
    if (target?.isConnected) {
      window.requestAnimationFrame(() => target.focus({ preventScroll: true }));
    }
  });

  const handleOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      closeAndRestoreFocus();
    }
  });

  const activeIndex =
    gallery.length > 0
      ? (((initialIndex + offset) % gallery.length) + gallery.length) % gallery.length
      : 0;
  const activeItem = gallery[activeIndex];
  const hasMultiple = gallery.length > 1;

  const handlePrev = usePersistCallback(() => setOffset((prev) => prev - 1));
  const handleNext = usePersistCallback(() => setOffset((prev) => prev + 1));
  const handleZoomIn = usePersistCallback(() => zoomRef.current?.zoomIn());
  const handleZoomOut = usePersistCallback(() => zoomRef.current?.zoomOut());

  const handleDownload = usePersistCallback(() => {
    if (!activeItem) {
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = activeItem.src;
    anchor.download = activeItem.name || activeItem.alt || 'image';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (zoomRef.current?.pan(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!hasMultiple) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      handlePrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      handleNext();
    }
  });

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogPopup
        variant="media"
        showCloseButton={false}
        onKeyDown={handleKeyDown}
        className="relative flex max-h-[94vh] max-w-[96vw] flex-col items-center justify-center gap-3 p-4 outline-none"
      >
        <ImageLightboxToolbar
          zoomLevel={zoomLevel}
          onZoomOut={handleZoomOut}
          onZoomIn={handleZoomIn}
          onDownload={handleDownload}
          onClose={closeAndRestoreFocus}
        />

        {hasMultiple ? (
          <>
            <Button
              variant="media-navigation"
              size="icon-sm-pill"
              aria-label="Previous image"
              onClick={handlePrev}
              className="left-4"
            >
              <ChevronLeft className="size-5" />
            </Button>
            <Button
              variant="media-navigation"
              size="icon-sm-pill"
              aria-label="Next image"
              onClick={handleNext}
              className="right-4"
            >
              <ChevronRight className="size-5" />
            </Button>
          </>
        ) : null}

        {activeItem ? (
          <ZoomableImage
            ref={zoomRef}
            src={activeItem.src}
            alt={activeItem.alt ?? activeItem.name ?? ''}
            onZoomChange={setZoomLevel}
          />
        ) : null}

        {activeItem ? (
          <div className="flex items-center gap-2 rounded-full bg-scrim/65 px-3 py-1 text-xs text-on-solid backdrop-blur-sm">
            {hasMultiple ? (
              <span className="font-mono tabular-nums">
                {activeIndex + 1} / {gallery.length}
              </span>
            ) : null}
            {activeItem.name || activeItem.alt ? (
              <span className="max-w-72 truncate">{activeItem.name || activeItem.alt}</span>
            ) : null}
            {zoomLevel > 1 ? (
              <span className="font-mono tabular-nums opacity-80">
                {Math.round(zoomLevel * 100)}%
              </span>
            ) : null}
          </div>
        ) : null}
      </DialogPopup>
    </Dialog>
  );
});
