import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FolderCode } from '../../icons';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';
import { deriveProjectMonogram, deriveProjectMonogramToneClass } from './project-favicon-helpers';

export interface ProjectFaviconProps {
  readonly title?: string;
  readonly iconDataUrl?: string;
  readonly className?: string;
}

export const ProjectFavicon = memo(function ProjectFavicon({
  title,
  iconDataUrl,
  className,
}: ProjectFaviconProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const handleImageError = usePersistCallback(() => {
    setFailedSrc(iconDataUrl ?? null);
  });

  if (iconDataUrl && failedSrc !== iconDataUrl) {
    return (
      <Image
        src={iconDataUrl}
        alt=""
        aria-hidden="true"
        data-slot="project-favicon"
        className={cn('size-3.5 shrink-0 rounded-sm object-contain', className)}
        onError={handleImageError}
      />
    );
  }

  const monogram = title ? deriveProjectMonogram(title) : '';
  if (monogram) {
    const toneClass = deriveProjectMonogramToneClass(title ?? '');
    return (
      <span
        aria-hidden="true"
        data-slot="project-monogram"
        className={cn(
          'inline-flex size-3.5 shrink-0 items-center justify-center rounded-sm font-mono text-5xs font-bold leading-none select-none',
          toneClass,
          className,
        )}
      >
        {monogram}
      </span>
    );
  }

  return (
    <FolderCode
      aria-hidden="true"
      data-slot="project-favicon-fallback"
      className={cn('size-3.5 shrink-0 text-icon-muted', className)}
    />
  );
});
