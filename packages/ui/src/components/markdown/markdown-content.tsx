import { type MouseEvent, memo, useMemo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';
import { Link } from '../link/link';
import { MarkdownCodeBlock } from './markdown-code-block';

export interface MarkdownContentProps {
  readonly text: string;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly wrapLabel?: string;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly className?: string;
}

const REMARK_PLUGINS = [remarkGfm];

function isFileHref(href: string): boolean {
  return (
    href.startsWith('file://') ||
    href.startsWith('/') ||
    href.startsWith('./') ||
    href.startsWith('../')
  );
}

export const MarkdownContent = memo(function MarkdownContent({
  text,
  copyLabel,
  copiedLabel,
  wrapLabel,
  onOpenLink,
  onPreviewImage,
  className,
}: MarkdownContentProps) {
  const handleLinkClick = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    const href = event.currentTarget.getAttribute('href') ?? '';
    if (!href) {
      return;
    }
    if (onOpenLink) {
      event.preventDefault();
      onOpenLink(href, isFileHref(href));
    }
  });

  const handleImageClick = usePersistCallback((event: MouseEvent<HTMLImageElement>) => {
    const src = event.currentTarget.getAttribute('src');
    if (src && onPreviewImage) {
      onPreviewImage(src, event.currentTarget.getAttribute('alt') ?? undefined);
    }
  });

  const components = useMemo<Components>(
    () => ({
      code({ className: codeClass, children }) {
        const content = String(children ?? '').replace(/\n$/, '');
        const match = /language-([\w-]+)/.exec(codeClass ?? '');
        const isBlock = Boolean(match) || content.includes('\n');
        if (isBlock) {
          return (
            <MarkdownCodeBlock
              code={content}
              language={match?.[1]}
              copyLabel={copyLabel}
              copiedLabel={copiedLabel}
              wrapLabel={wrapLabel}
            />
          );
        }
        return (
          <code className="rounded-sm bg-secondary px-1 py-0.5 font-mono text-xs text-foreground dark:bg-input/40">
            {children}
          </code>
        );
      },
      pre({ children }) {
        return <>{children}</>;
      },
      a({ href, children }) {
        const target = href && !isFileHref(href) ? '_blank' : undefined;
        return (
          <Link href={href} target={target} onClick={handleLinkClick}>
            {children}
          </Link>
        );
      },
      img({ src, alt }) {
        if (!src) {
          return null;
        }
        return (
          <Image
            src={src}
            alt={alt ?? ''}
            onClick={handleImageClick}
            className="my-2 max-h-72 cursor-zoom-in rounded-lg border border-border object-contain"
          />
        );
      },
      table({ children }) {
        return (
          <div className="my-2.5 overflow-x-auto rounded-lg border border-border/70">
            <table className="w-full border-collapse text-left text-xs">{children}</table>
          </div>
        );
      },
      th({ children }) {
        return (
          <th className="border-b border-border/70 bg-secondary/70 px-3 py-1.5 font-medium text-foreground">
            {children}
          </th>
        );
      },
      td({ children }) {
        return <td className="border-b border-border/50 px-3 py-1.5">{children}</td>;
      },
    }),
    [copiedLabel, copyLabel, wrapLabel],
  );

  return (
    <div
      data-slot="markdown-content"
      className={cn(
        'min-w-0 space-y-2.5 text-sm leading-relaxed text-foreground [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:text-sm [&_h3]:font-medium [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5',
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
