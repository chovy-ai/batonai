import { memo } from 'react';
import { Download, X, ZoomIn, ZoomOut } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface ImageLightboxToolbarProps {
  readonly zoomLevel: number;
  readonly onZoomOut: () => void;
  readonly onZoomIn: () => void;
  readonly onDownload: () => void;
  readonly onClose: () => void;
}

export const ImageLightboxToolbar = memo(function ImageLightboxToolbar({
  zoomLevel,
  onZoomOut,
  onZoomIn,
  onDownload,
  onClose,
}: ImageLightboxToolbarProps) {
  return (
    <div className="fixed top-4 right-4 z-30 flex items-center gap-1.5">
      <SharedTooltipTrigger label="Zoom out">
        <Button
          variant="media-close"
          size="icon-sm-pill"
          disabled={zoomLevel <= 1}
          aria-label="Zoom out"
          onClick={onZoomOut}
        >
          <ZoomOut className="size-4" />
        </Button>
      </SharedTooltipTrigger>
      <SharedTooltipTrigger label="Zoom in">
        <Button
          variant="media-close"
          size="icon-sm-pill"
          disabled={zoomLevel >= 8}
          aria-label="Zoom in"
          onClick={onZoomIn}
        >
          <ZoomIn className="size-4" />
        </Button>
      </SharedTooltipTrigger>
      <SharedTooltipTrigger label="Download">
        <Button
          variant="media-close"
          size="icon-sm-pill"
          aria-label="Download image"
          onClick={onDownload}
        >
          <Download className="size-4" />
        </Button>
      </SharedTooltipTrigger>
      <SharedTooltipTrigger label="Close">
        <Button
          variant="media-close"
          size="icon-sm-pill"
          aria-label="Close lightbox"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
});
