import { type MouseEvent, memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Image as ImageIcon } from '../../icons';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';
import { isExternalHref } from './markdown-file-link-utils';

export interface MarkdownImageProps {
  readonly src: string;
  readonly alt?: string;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
}

function isDirectImageUrl(src: string): boolean {
  const lower = src.trim().toLowerCase();
  return (
    isExternalHref(lower) ||
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('/files/')
  );
}

export const MarkdownImage = memo(function MarkdownImage({
  src,
  alt = '',
  resolveWorkspaceImage,
  onPreviewImage,
}: MarkdownImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(() =>
    isDirectImageUrl(src) ? src : undefined,
  );
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (isDirectImageUrl(src)) {
      setResolvedSrc(src);
      setLoading(true);
      return;
    }
    if (!resolveWorkspaceImage) {
      setResolvedSrc(src);
      setLoading(true);
      return;
    }
    let cancelled = false;
    let objectUrl: string | undefined;
    setLoading(true);
    void resolveWorkspaceImage(src)
      .then((url) => {
        if (cancelled) {
          if (url?.startsWith('blob:')) {
            URL.revokeObjectURL(url);
          }
          return;
        }
        if (url) {
          objectUrl = url.startsWith('blob:') ? url : undefined;
          setResolvedSrc(url);
        } else {
          setFailed(true);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [resolveWorkspaceImage, src]);

  const handleLoad = usePersistCallback(() => {
    setLoading(false);
    setFailed(false);
  });

  const handleError = usePersistCallback(() => {
    setLoading(false);
    setFailed(true);
  });

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!resolvedSrc || !onPreviewImage) {
      return;
    }
    event.preventDefault();
    onPreviewImage(resolvedSrc, alt || undefined);
  });

  if (failed) {
    return (
      <span
        data-slot="markdown-image-fallback"
        className="my-1.5 inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-secondary px-2.5 py-1 text-xs text-muted-foreground"
      >
        <ImageIcon className="size-3.5 shrink-0" aria-hidden />
        <span className="max-w-60 truncate">{alt || src}</span>
      </span>
    );
  }

  const imageNode = resolvedSrc ? (
    <Image
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      onLoad={handleLoad}
      onError={handleError}
      className={cn(
        'max-h-[30rem] max-w-[min(100%,30rem)] rounded-lg border border-border/70 object-contain',
        loading && 'sr-only',
      )}
    />
  ) : null;

  return (
    <span className="relative my-2 inline-block max-w-[min(100%,30rem)] align-top">
      {loading ? (
        <span
          aria-hidden
          className="block aspect-video w-64 animate-pulse rounded-lg border border-border/60 bg-secondary"
        />
      ) : null}
      {imageNode && onPreviewImage ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label={alt ? `Preview image: ${alt}` : 'Preview image'}
          className="block cursor-zoom-in border-0 bg-transparent p-0"
        >
          {imageNode}
        </button>
      ) : (
        imageNode
      )}
    </span>
  );
});
