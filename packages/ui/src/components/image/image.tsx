import { type ImgHTMLAttributes, memo, type ReactNode, type SyntheticEvent, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';

export interface ImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  readonly fallback?: ReactNode;
}

export const Image = memo(function Image({
  alt = '',
  className,
  fallback,
  onError,
  onLoad,
  src,
  ...props
}: ImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>(undefined);
  const hasError = Boolean(fallback) && src !== undefined && failedSrc === src;

  const handleLoad = usePersistCallback((event: SyntheticEvent<HTMLImageElement>) => {
    if (failedSrc !== undefined) {
      setFailedSrc(undefined);
    }
    onLoad?.(event);
  });

  const handleError = usePersistCallback((event: SyntheticEvent<HTMLImageElement>) => {
    if (fallback && typeof src === 'string') {
      setFailedSrc(src);
    }
    onError?.(event);
  });

  if (hasError) {
    return <>{fallback}</>;
  }

  return (
    <img
      alt={alt}
      src={src}
      onLoad={handleLoad}
      onError={handleError}
      className={cn('max-w-full', className)}
      {...props}
    />
  );
});
