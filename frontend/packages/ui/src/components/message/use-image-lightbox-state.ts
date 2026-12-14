import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { ImageLightboxItem } from './image-lightbox';
import type { ZoomableImageHandle } from './zoomable-image';

const EMPTY_IMAGES: readonly ImageLightboxItem[] = [];

export function useImageLightboxState(input: {
  readonly src?: string;
  readonly alt?: string;
  readonly images?: readonly ImageLightboxItem[];
  readonly initialIndex: number;
  readonly onClose: () => void;
}) {
  const { src, alt, images = EMPTY_IMAGES, initialIndex, onClose } = input;
  const gallery = useMemo<readonly ImageLightboxItem[]>(
    () => (images.length > 0 ? images : src ? [{ src, alt, name: alt }] : EMPTY_IMAGES),
    [alt, images, src],
  );
  const isOpen = gallery.length > 0;
  const [offset, setOffset] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const zoomRef = useRef<ZoomableImageHandle | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const emptyAreaPressRef = useRef(false);
  const lastSessionKeyRef = useRef<string>('');
  const sessionKey = `${initialIndex}:${src ?? ''}`;

  useEffect(() => {
    if (!isOpen) {
      lastSessionKeyRef.current = '';
      setFailedSrc(null);
      return;
    }
    if (lastSessionKeyRef.current !== sessionKey) {
      lastSessionKeyRef.current = sessionKey;
      setOffset(0);
      setZoomLevel(1);
      setFailedSrc(null);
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
  const isFailed = Boolean(activeItem && (!activeItem.src || failedSrc === activeItem.src));

  const handlePrev = usePersistCallback(() => setOffset((prev) => prev - 1));
  const handleNext = usePersistCallback(() => setOffset((prev) => prev + 1));
  const handleZoomIn = usePersistCallback(() => zoomRef.current?.zoomIn());
  const handleZoomOut = usePersistCallback(() => zoomRef.current?.zoomOut());
  const handleImageError = usePersistCallback(() => {
    if (activeItem) {
      setFailedSrc(activeItem.src);
    }
  });
  const handlePopupPointerDown = usePersistCallback((event: PointerEvent<HTMLDivElement>) => {
    emptyAreaPressRef.current = event.target === event.currentTarget;
  });
  const handlePopupPointerUp = usePersistCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) {
      emptyAreaPressRef.current = false;
    }
  });
  const handlePopupClick = usePersistCallback((event: MouseEvent<HTMLDivElement>) => {
    if (emptyAreaPressRef.current && event.target === event.currentTarget) {
      closeAndRestoreFocus();
    }
    emptyAreaPressRef.current = false;
  });
  const handleDownload = usePersistCallback(() => {
    if (!activeItem?.src) {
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

  return {
    gallery,
    isOpen,
    zoomLevel,
    setZoomLevel,
    zoomRef,
    activeIndex,
    activeItem,
    hasMultiple,
    isFailed,
    closeAndRestoreFocus,
    handleOpenChange,
    handlePrev,
    handleNext,
    handleZoomIn,
    handleZoomOut,
    handleImageError,
    handlePopupPointerDown,
    handlePopupPointerUp,
    handlePopupClick,
    handleDownload,
    handleKeyDown,
  };
}
