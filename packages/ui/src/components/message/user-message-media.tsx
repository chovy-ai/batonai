import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';

export interface UserMessageImageItem {
  readonly id: string;
  readonly name: string;
  readonly url: string;
}

export interface UserMessageMediaProps {
  readonly images: readonly UserMessageImageItem[];
  readonly cornerClassName?: string;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
}

const MEDIA_EDGE_CLASS_NAME =
  'relative after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-2xl after:ring-1 after:ring-inset after:ring-scrim/9 dark:after:ring-on-solid/12';

export const UserMessageMedia = memo(function UserMessageMedia({
  images,
  cornerClassName,
  onPreviewImage,
}: UserMessageMediaProps) {
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const src = event.currentTarget.dataset.src;
    const alt = event.currentTarget.dataset.alt;
    const idx = Number.parseInt(event.currentTarget.dataset.index ?? '0', 10);
    if (src && onPreviewImage) {
      onPreviewImage(src, alt, Number.isFinite(idx) ? idx : 0);
    }
  });

  if (images.length === 0) {
    return null;
  }

  if (images.length === 1) {
    const image = images[0];
    if (!image) {
      return null;
    }
    return (
      <div
        data-slot="user-message-media"
        className={cn(
          MEDIA_EDGE_CLASS_NAME,
          'max-w-full overflow-hidden rounded-2xl bg-background/70',
          cornerClassName,
        )}
      >
        <button
          type="button"
          data-src={image.url}
          data-alt={image.name}
          data-index="0"
          aria-label={`Preview ${image.name}`}
          onClick={handleClick}
          className="block h-full w-full cursor-zoom-in transition-opacity hover:opacity-95"
        >
          <Image
            src={image.url}
            alt={image.name}
            className="block h-48 w-auto min-w-24 max-w-full transform-gpu object-contain"
          />
        </button>
      </div>
    );
  }

  const count = images.length;

  return (
    <div
      data-slot="user-message-collage"
      className={cn(
        MEDIA_EDGE_CLASS_NAME,
        'grid w-80 max-w-full gap-px overflow-hidden rounded-2xl bg-scrim/9 dark:bg-on-solid/12',
        count === 2
          ? 'auto-rows-[12rem] grid-cols-2'
          : count === 3
            ? 'auto-rows-[calc(6rem-0.5px)] grid-cols-[3fr_2fr]'
            : 'auto-rows-[6rem] grid-cols-2',
        cornerClassName,
      )}
    >
      {images.map((image, idx) => {
        const spanTall = count === 3 && idx === 0;
        const spanWide = count > 3 && count % 2 === 1 && idx === count - 1;
        return (
          <button
            key={image.id}
            type="button"
            data-src={image.url}
            data-alt={image.name}
            data-index={String(idx)}
            aria-label={`Preview ${image.name}`}
            onClick={handleClick}
            className={cn(
              'relative block h-full w-full cursor-zoom-in overflow-hidden bg-background',
              spanTall && 'row-span-2',
              spanWide && 'col-span-2',
            )}
          >
            <Image
              src={image.url}
              alt={image.name}
              className="block size-full transform-gpu object-cover"
            />
          </button>
        );
      })}
    </div>
  );
});
