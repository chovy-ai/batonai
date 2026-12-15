import { type MouseEvent, memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Globe } from '../../icons';
import { Link } from '../link/link';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface MarkdownExternalLinkProps {
  readonly href: string;
  readonly children: ReactNode;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
}

const FAVICON_CLASS = 'inline-block size-[14px] [vertical-align:-0.125em]';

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

export const MarkdownExternalLink = memo(function MarkdownExternalLink({
  href,
  children,
  onOpenLink,
}: MarkdownExternalLinkProps) {
  const host = extractHost(href);

  const handleClick = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (onOpenLink) {
      event.preventDefault();
      onOpenLink(href, false);
    }
  });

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
            <Globe className={FAVICON_CLASS} />
          </span>
        ) : null}
        {children}
      </Link>
    </SharedTooltipTrigger>
  );
});
