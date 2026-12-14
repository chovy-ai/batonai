import { memo, type SyntheticEvent, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Maximize2, Minimize2, Minus, Plus } from '../../icons';
import { Button } from '../button/button';
import { Image } from '../image/image';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import type { FilePreviewSurfaceLabels } from './workspace-files-types';

export interface FileImagePreviewProps {
  readonly path: string;
  readonly url: string;
  readonly labels: FilePreviewSurfaceLabels;
  readonly onImageClick: () => void;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

export const FileImagePreview = memo(function FileImagePreview({
  path,
  url,
  labels,
  onImageClick,
}: FileImagePreviewProps) {
  const [natural, setNatural] = useState<{
    readonly width: number;
    readonly height: number;
  } | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const scale = zoom ?? 1;
  const imageStyle = useMemo(
    () =>
      natural && zoom !== null ? { width: `${Math.round(natural.width * zoom)}px` } : undefined,
    [natural, zoom],
  );

  const handleLoad = usePersistCallback((event: SyntheticEvent<HTMLImageElement>) => {
    const target = event.currentTarget;
    setNatural({ width: target.naturalWidth, height: target.naturalHeight });
    setFailed(false);
  });
  const handleError = usePersistCallback(() => {
    setFailed(true);
  });
  const handleZoomOut = usePersistCallback(() => {
    setZoom((current) => Math.max(MIN_ZOOM, Math.round(((current ?? 1) / 1.25) * 100) / 100));
  });
  const handleZoomIn = usePersistCallback(() => {
    setZoom((current) => Math.min(MAX_ZOOM, Math.round((current ?? 1) * 1.25 * 100) / 100));
  });
  const handleFit = usePersistCallback(() => setZoom(null));
  const handleActual = usePersistCallback(() => setZoom(1));
  const handleRetry = usePersistCallback(() => {
    setFailed(false);
    setNatural(null);
  });

  if (failed) {
    return (
      <div
        role="alert"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-xs leading-relaxed"
      >
        <p className="text-destructive-foreground">
          {labels.imageError ?? 'Unable to load image.'}
        </p>
        <Button type="button" size="xs" variant="outline" onClick={handleRetry}>
          {labels.retry ?? 'Try again'}
        </Button>
      </div>
    );
  }

  return (
    <div data-slot="file-image-preview" className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-background px-3 py-1 text-xs text-muted-foreground">
        <span className="tabular-nums">
          {natural
            ? `${natural.width.toLocaleString()} × ${natural.height.toLocaleString()}`
            : (labels.imageLoading ?? 'Loading image…')}
        </span>
        <div className="flex items-center gap-1">
          <SharedTooltipTrigger label={labels.zoomOut ?? 'Zoom out'} side="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={scale <= MIN_ZOOM}
              aria-label={labels.zoomOut ?? 'Zoom out'}
              onClick={handleZoomOut}
            >
              <Minus className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          <span className="min-w-10 text-center tabular-nums">{`${Math.round(scale * 100)}%`}</span>
          <SharedTooltipTrigger label={labels.zoomIn ?? 'Zoom in'} side="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={scale >= MAX_ZOOM}
              aria-label={labels.zoomIn ?? 'Zoom in'}
              onClick={handleZoomIn}
            >
              <Plus className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={labels.fitImage ?? 'Fit image'} side="bottom">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={zoom === null}
              aria-label={labels.fitImage ?? 'Fit image'}
              onPressedChange={handleFit}
            >
              <Minimize2 className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={labels.actualSize ?? 'Actual image size'} side="bottom">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={zoom === 1}
              aria-label={labels.actualSize ?? 'Actual image size'}
              onPressedChange={handleActual}
            >
              <Maximize2 className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-code/40 p-6">
        <button
          type="button"
          aria-label={labels.openLightbox}
          onClick={onImageClick}
          className="cursor-zoom-in rounded-lg border border-border/70 bg-card p-2 transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Image
            src={url}
            alt={path}
            onLoad={handleLoad}
            onError={handleError}
            style={imageStyle}
            className={
              zoom === null
                ? 'max-h-96 max-w-full rounded-sm object-contain'
                : 'max-w-none rounded-sm object-contain'
            }
          />
        </button>
      </div>
    </div>
  );
});
