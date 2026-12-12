import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Dialog } from '../dialog/dialog';
import { DialogPopup } from '../dialog/dialog-popup';
import { Image } from '../image/image';

export interface ImageLightboxProps {
  readonly src?: string;
  readonly alt?: string;
  readonly onClose: () => void;
}

export const ImageLightbox = memo(function ImageLightbox({
  src,
  alt,
  onClose,
}: ImageLightboxProps) {
  const handleOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      onClose();
    }
  });

  return (
    <Dialog open={Boolean(src)} onOpenChange={handleOpenChange}>
      <DialogPopup className="max-w-4xl bg-background/95 p-3">
        {src ? (
          <div className="flex flex-col items-center gap-2">
            <Image
              src={src}
              alt={alt ?? ''}
              className="max-h-[80vh] w-auto rounded-lg object-contain"
            />
            {alt ? <span className="text-xs text-muted-foreground">{alt}</span> : null}
          </div>
        ) : null}
      </DialogPopup>
    </Dialog>
  );
});
