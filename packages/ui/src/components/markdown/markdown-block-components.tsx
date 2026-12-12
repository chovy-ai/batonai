import { type ComponentProps, createElement, type MouseEvent, type ReactNode } from 'react';
import type { Components } from 'react-markdown';
import { Link } from '../link/link';
import { computeOrderedListStyle, extractKatexSourceFromNode } from './markdown-block-helpers';
import { MarkdownBlockquote } from './markdown-blockquote';
import { MarkdownCodeBlock } from './markdown-code-block';
import { MarkdownDetails } from './markdown-details';
import { MarkdownExternalLink } from './markdown-external-link';
import { MarkdownFileLink } from './markdown-file-link';
import { isFileHref, looksLikeRelativeFilePath, parseFileLink } from './markdown-file-link-utils';
import { MarkdownImage } from './markdown-image';
import { MarkdownMermaidBlock } from './markdown-mermaid-block';
import { MarkdownTable } from './markdown-table';
import { extractFenceTitle } from './syntax-highlight';

export interface CreateMarkdownComponentsInput {
  readonly streaming: boolean;
  readonly headingLevelOffset: number;
  readonly cwd?: string;
  readonly duplicateBasenames?: ReadonlySet<string>;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly wrapLabel?: string;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onRunShellCommand?: (command: string) => void;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
  readonly renderMarkdownPreview: (source: string) => ReactNode;
  readonly handleHashLink: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export function createMarkdownComponents(input: CreateMarkdownComponentsInput): Components {
  const {
    streaming,
    headingLevelOffset,
    cwd,
    duplicateBasenames,
    copyLabel,
    copiedLabel,
    wrapLabel,
    onOpenLink,
    onPreviewImage,
    onRunShellCommand,
    resolveWorkspaceImage,
    renderMarkdownPreview,
    handleHashLink,
  } = input;

  const heading =
    (level: 1 | 2 | 3 | 4 | 5 | 6) =>
    ({ children, ...rest }: ComponentProps<'h1'>) => {
      const lvl = headingLevelOffset > 0 ? Math.min(6, level + headingLevelOffset) : undefined;
      return createElement(`h${level}`, lvl ? { ...rest, 'aria-level': lvl } : rest, children);
    };

  return {
    h1: heading(1),
    h2: heading(2),
    h3: heading(3),
    h4: heading(4),
    h5: heading(5),
    h6: heading(6),
    ol: ({ start, children, style, ...rest }) => (
      <ol start={start} style={computeOrderedListStyle(start, children, style)} {...rest}>
        {children}
      </ol>
    ),
    blockquote: MarkdownBlockquote,
    table: MarkdownTable,
    pre: ({ children }) => <>{children}</>,
    code: ({ className: codeClass, children, node }) => {
      const content = String(children ?? '').replace(/\n$/, '');
      const langMatch = /language-([\w+-]+)/.exec(codeClass ?? '');
      const lang = langMatch?.[1];
      const isBlock = Boolean(langMatch) || content.includes('\n');
      const meta = (node?.data as { meta?: string } | undefined)?.meta;
      if (isBlock) {
        if (lang?.toLowerCase() === 'mermaid') {
          return (
            <MarkdownMermaidBlock
              code={content}
              streaming={streaming}
              onPreviewImage={onPreviewImage}
            />
          );
        }
        return (
          <MarkdownCodeBlock
            code={content}
            language={lang}
            fenceTitle={extractFenceTitle(meta)}
            streaming={streaming}
            copyLabel={copyLabel}
            copiedLabel={copiedLabel}
            wrapLabel={wrapLabel}
            onRunShellCommand={onRunShellCommand}
            renderMarkdownPreview={renderMarkdownPreview}
          />
        );
      }
      const trimmed = content.trim();
      if (onOpenLink && looksLikeRelativeFilePath(trimmed)) {
        const parsed = parseFileLink(trimmed);
        return (
          <MarkdownFileLink
            href={trimmed}
            cwd={cwd}
            disambiguate={duplicateBasenames?.has(parsed.displayName)}
            onOpenLink={onOpenLink}
          >
            {trimmed}
          </MarkdownFileLink>
        );
      }
      return <code className={codeClass}>{children}</code>;
    },
    a: ({ href, children, id, title, className }) => {
      const targetHref = href ?? '';
      if (targetHref.startsWith('#')) {
        return (
          <Link
            href={targetHref}
            id={id}
            title={title}
            className={className}
            onClick={handleHashLink}
          >
            {children}
          </Link>
        );
      }
      if (isFileHref(targetHref)) {
        const parsed = parseFileLink(targetHref);
        return (
          <MarkdownFileLink
            href={targetHref}
            cwd={cwd}
            disambiguate={duplicateBasenames?.has(parsed.displayName)}
            onOpenLink={onOpenLink}
          >
            {children}
          </MarkdownFileLink>
        );
      }
      return (
        <MarkdownExternalLink href={targetHref} onOpenLink={onOpenLink}>
          {children}
        </MarkdownExternalLink>
      );
    },
    img: ({ src, alt }) =>
      src ? (
        <MarkdownImage
          src={src}
          alt={alt ?? ''}
          resolveWorkspaceImage={resolveWorkspaceImage}
          onPreviewImage={onPreviewImage}
        />
      ) : null,
    input: ({ type, checked, 'aria-label': ariaLabel, ...rest }: ComponentProps<'input'>) => {
      if (type === 'checkbox') {
        return (
          <input
            type="checkbox"
            checked={checked}
            aria-label={ariaLabel ?? (checked ? 'Completed task' : 'Incomplete task')}
            {...rest}
          />
        );
      }
      return <input type={type} checked={checked} aria-label={ariaLabel} {...rest} />;
    },
    span: ({ className: spanClass, children, node, ...rest }) => {
      if (spanClass?.includes('katex')) {
        const tex = extractKatexSourceFromNode(node);
        return (
          <span
            className={spanClass}
            data-markdown-math="true"
            data-markdown-copy={tex ? `$${tex}$` : undefined}
            {...rest}
          >
            {children}
          </span>
        );
      }
      return (
        <span className={spanClass} {...rest}>
          {children}
        </span>
      );
    },
    details: ({ children, open, dir }: ComponentProps<'details'> & { children?: ReactNode }) => (
      <MarkdownDetails open={open} dir={dir}>
        {children}
      </MarkdownDetails>
    ),
  } as Components;
}
