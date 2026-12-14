import { type MouseEvent, memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Globe } from '../../icons';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';
import { Link } from '../link/link';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface MarkdownExternalLinkProps {
  readonly href: string;
  readonly children: ReactNode;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
}

const FAVICON_CLASS = 'inline-block size-[14px] [vertical-align:-0.125em]';
const failedFaviconHosts = new Set<string>();

function extractHost(href: string): string | null {
  try {
    const parsed = new URL(href);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.hostname;
  } catch {
    return null;
  }
}

function faviconUrlForHost(host: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
}

export const MarkdownExternalLink = memo(function MarkdownExternalLink({
  href,
  children,
  onOpenLink,
}: MarkdownExternalLinkProps) {
  const host = extractHost(href);
  const [failedHost, setFailedHost] = useState<string | null>(null);

  const handleClick = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (onOpenLink) {
      event.preventDefault();
      onOpenLink(href, false);
    }
  });

  const handleFaviconError = usePersistCallback(() => {
    if (host) {
      failedFaviconHosts.add(host);
      setFailedHost(host);
    }
  });

  const showGlobe = !host || failedHost === host || failedFaviconHosts.has(host);

  return (
    <SharedTooltipTrigger label={href}>
      <Link
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className="text-info-foreground"
      >
        {host ? (
          <span className="ms-[0.15em] me-[0.2em]" aria-hidden>
            {showGlobe ? (
              <Globe className={FAVICON_CLASS} />
            ) : (
              <Image
                src={faviconUrlForHost(host)}
                alt=""
                loading="lazy"
                draggable={false}
                className={cn(FAVICON_CLASS, 'rounded-sm')}
                onError={handleFaviconError}
              />
            )}
          </span>
        ) : null}
        {children}
      </Link>
    </SharedTooltipTrigger>
  );
});
