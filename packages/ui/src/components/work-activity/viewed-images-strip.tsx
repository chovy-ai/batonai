import { type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Image } from '../image/image';
import { ImageLightbox, type ImageLightboxItem } from '../message/image-lightbox';

export interface ViewedImageEntry {
  readonly id: string;
  readonly src: string;
  readonly alt?: string;
  readonly name?: string;
}

export interface ViewedImagesStripProps {
  readonly images: readonly ViewedImageEntry[];
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void;
}

export const ViewedImagesStrip = memo(function ViewedImagesStrip({
  images,
  onPreviewImage,
  onPreviewGallery,
}: ViewedImagesStripProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const galleryItems = useMemo<readonly ImageLightboxItem[]>(
    () => images.map((img) => ({ src: img.src, alt: img.alt, name: img.name ?? img.alt })),
    [images],
  );

  const handleThumbClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const rawIdx = event.currentTarget.dataset.imageIndex;
    const index = rawIdx ? Number.parseInt(rawIdx, 10) : 0;
    const item = images[index];
    if (!item) {
      return;
    }
    if (onPreviewGallery) {
      onPreviewGallery(galleryItems, index);
      return;
    }
    if (images.length === 1 && onPreviewImage) {
      onPreviewImage(item.src, item.alt, index);
      return;
    }
    setLightboxIndex(index);
  });

  const handleCloseLightbox = usePersistCallback(() => {
    setLightboxIndex(null);
  });

  if (images.length === 0) {
    return null;
  }

  return (
    <>
      <div
        data-slot="viewed-images-strip"
        className="ms-7 flex flex-wrap items-start gap-2 pt-1 pb-1"
      >
        {images.map((image, index) => (
          <button
            key={image.id}
            type="button"
            data-image-index={index}
            aria-label={image.alt ?? image.name ?? `Preview image ${index + 1}`}
            onClick={handleThumbClick}
            className="group/thumb cursor-zoom-in overflow-hidden rounded-lg border border-border/70 bg-secondary/40 transition-colors hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
          >
            <Image
              src={image.src}
              alt={image.alt ?? image.name ?? ''}
              className="max-h-40 max-w-64 object-contain transition-transform duration-150 group-hover/thumb:scale-[1.01]"
            />
          </button>
        ))}
      </div>
      {lightboxIndex !== null ? (
        <ImageLightbox
          images={galleryItems}
          initialIndex={lightboxIndex}
          onClose={handleCloseLightbox}
        />
      ) : null}
    </>
  );
});
