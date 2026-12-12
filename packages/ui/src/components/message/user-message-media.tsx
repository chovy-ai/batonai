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
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
}

export const UserMessageMedia = memo(function UserMessageMedia({
  images,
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
      <button
        type="button"
        data-src={image.url}
        data-alt={image.name}
        data-index="0"
        onClick={handleClick}
        className="max-w-xs cursor-zoom-in overflow-hidden rounded-2xl ring-1 ring-inset ring-foreground/10 transition-opacity hover:opacity-95"
      >
        <Image src={image.url} alt={image.name} className="max-h-48 w-auto object-contain" />
      </button>
    );
  }

  const visible = images.slice(0, 4);
  const extraCount = images.length - visible.length;

  return (
    <div
      data-slot="user-message-collage"
      className={cn(
        'grid w-80 max-w-[85%] gap-px overflow-hidden rounded-2xl bg-border/60 ring-1 ring-inset ring-foreground/10',
        visible.length === 2 ? 'grid-cols-2' : 'grid-cols-2',
      )}
    >
      {visible.map((image, idx) => {
        const spanFull = visible.length === 3 && idx === 0;
        const showExtra = extraCount > 0 && idx === visible.length - 1;
        return (
          <button
            key={image.id}
            type="button"
            data-src={image.url}
            data-alt={image.name}
            data-index={String(idx)}
            onClick={handleClick}
            className={cn(
              'relative cursor-zoom-in overflow-hidden bg-secondary',
              spanFull ? 'col-span-2 h-36' : 'h-32',
            )}
          >
            <Image src={image.url} alt={image.name} className="size-full object-cover" />
            {showExtra ? (
              <span className="absolute inset-0 flex items-center justify-center bg-scrim/55 font-mono text-sm font-semibold text-on-solid">
                +{extraCount}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
});
