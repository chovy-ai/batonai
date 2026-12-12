import {
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type PointerEvent,
  type SyntheticEvent,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';
import {
  computeZoomDisplaySize,
  panZoomViewport,
  type ZoomableImageHandle,
  type ZoomableImageProps,
} from './zoomable-image-helpers';

export type { ZoomableImageHandle, ZoomableImageProps };

const MAX_ZOOM = 8;
export const ZoomableImage = memo(function ZoomableImage({
  src,
  alt,
  onZoomChange,
  onError,
  ref,
}: ZoomableImageProps) {
  const viewportRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(
    null,
  );
  const suppressClickRef = useRef(false);
  const lastSrcRef = useRef(src);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (lastSrcRef.current !== src) {
      lastSrcRef.current = src;
      setZoom(1);
      onZoomChange?.(1);
    }
  }, [onZoomChange, src]);

  const changeZoom = usePersistCallback((next: number, point?: { x: number; y: number }) => {
    const viewport = viewportRef.current;
    const clamped = Math.min(MAX_ZOOM, Math.max(1, Number(next.toFixed(2))));
    if (!viewport || clamped === zoom) {
      return;
    }
    const bounds = viewport.getBoundingClientRect();
    const x = point ? point.x - bounds.left : viewport.clientWidth / 2;
    const y = point ? point.y - bounds.top : viewport.clientHeight / 2;
    const anchorX = (viewport.scrollLeft + x) / zoom;
    const anchorY = (viewport.scrollTop + y) / zoom;
    flushSync(() => setZoom(clamped));
    onZoomChange?.(clamped);
    const resized = viewport.getBoundingClientRect();
    viewport.scrollLeft = anchorX * clamped - (bounds.left + x - resized.left);
    viewport.scrollTop = anchorY * clamped - (bounds.top + y - resized.top);
  });

  useImperativeHandle(
    ref,
    () => ({
      pan: (key: string) => panZoomViewport(viewportRef.current, zoom, key),
      zoomIn: () => changeZoom(zoom * 1.5),
      zoomOut: () => changeZoom(zoom / 1.5),
      reset: () => changeZoom(1),
    }),
    [zoom],
  );

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const handleWheel = (event: WheelEvent) => {
      if ((!event.ctrlKey && !event.metaKey) || event.deltaY === 0) {
        return;
      }
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
      changeZoom(zoom * Math.exp(-event.deltaY * scale * 0.01), {
        x: event.clientX,
        y: event.clientY,
      });
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [zoom]);

  const handleLoad = usePersistCallback((event: SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    setNaturalSize({ width: img.naturalWidth || 800, height: img.naturalHeight || 600 });
  });

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    changeZoom(zoom > 1 ? 1 : 2, { x: event.clientX, y: event.clientY });
  });

  const handlePointerDown = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    const vp = viewportRef.current;
    if (!vp || zoom <= 1 || event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: vp.scrollLeft,
      top: vp.scrollTop,
    };
    setDragging(true);
  });

  const handlePointerMove = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    const vp = viewportRef.current;
    if (!drag || !vp || drag.id !== event.pointerId) {
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      suppressClickRef.current = true;
    }
    vp.scrollLeft = drag.left - dx;
    vp.scrollTop = drag.top - dy;
  });

  const handlePointerEnd = usePersistCallback(() => {
    dragRef.current = null;
    setDragging(false);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      changeZoom(zoom * 1.5);
    } else if (event.key === '-') {
      event.preventDefault();
      changeZoom(zoom / 1.5);
    } else if (event.key === '0') {
      event.preventDefault();
      changeZoom(1);
    }
  });

  const imageStyle = useMemo(() => computeZoomDisplaySize(naturalSize, zoom), [naturalSize, zoom]);

  return (
    <section
      ref={viewportRef}
      aria-label={`${alt || 'Image'}, zoomable`}
      className={cn(
        'max-h-[82vh] max-w-[90vw] overflow-auto overscroll-contain rounded-lg bg-background shadow-2xl ring-1 ring-border/70',
        zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in',
      )}
    >
      <button
        type="button"
        aria-label={`${alt || 'Image'}, toggle zoom`}
        className="block border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
      >
        <Image
          src={src}
          alt={alt}
          draggable={false}
          onLoad={handleLoad}
          onError={onError}
          style={imageStyle}
          className={cn(
            'block select-none object-contain',
            !imageStyle && 'max-h-[80vh] max-w-[88vw]',
          )}
        />
      </button>
    </section>
  );
});
