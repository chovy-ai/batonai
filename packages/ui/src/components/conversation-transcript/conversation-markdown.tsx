import { type MouseEvent, memo, useMemo } from 'react';
import ReactMarkdown, { type Components, defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { CodeBlock } from '../code-block/code-block';
import { Link } from '../link/link';
import { remarkResourcePaths } from './remark-resource-paths';

const plugins = [remarkGfm];
const resourcePlugins = [remarkGfm, remarkResourcePaths];
const blockedElements = ['img'];
const listStyle =
  'space-y-1 ps-5 marker:text-muted-foreground [&_:is(ul,ol)]:mt-1 [&_:is(ul,ol)]:ps-5 [&_li>p+p]:mt-2';

function safeLink(url: string): string {
  return /^(https?:\/\/|mailto:)/i.test(url) ? defaultUrlTransform(url) : '';
}

function canOpenResource(url: string): boolean {
  return (
    /^(?:https?:\/\/|file:)/i.test(url) ||
    (url.length > 0 &&
      !url.startsWith('#') &&
      !url.startsWith('//') &&
      (!/^[a-z][a-z0-9+.-]*:/i.test(url) || /:\d+(?:-\d+)?$/.test(url)))
  );
}

function resourceLink(url: string): string {
  return canOpenResource(url) ? url : safeLink(url);
}

const markdownComponents: Components = {
  a: ({ href, children }) =>
    href ? (
      <Link href={href} target="_blank" className="font-medium">
        {children}
      </Link>
    ) : (
      <span>{children}</span>
    ),
  pre: ({ node, children }) => {
    const code = node?.children.find(
      (child) => child.type === 'element' && child.tagName === 'code',
    );
    if (code?.type !== 'element') {
      return <pre className="baton-scrollbar overflow-x-auto">{children}</pre>;
    }
    const language = Array.isArray(code.properties.className)
      ? code.properties.className.find((name) => String(name).startsWith('language-'))
      : undefined;
    const text = code.children
      .map((child) => (child.type === 'text' ? child.value : ''))
      .join('')
      .replace(/\n$/, '');
    return (
      <CodeBlock
        code={text}
        language={language ? String(language).slice(9) : undefined}
        appearance="frameless"
      />
    );
  },
  table: ({ children }) => (
    <div className="baton-scrollbar overflow-x-auto">
      <table className="w-full border-collapse text-label [&_td]:border-b [&_th]:border-b [&_td]:border-border [&_th]:border-border [&_td]:p-2 [&_th]:p-2 [&_th]:text-left">
        {children}
      </table>
    </div>
  ),
  code: ({ children }) => (
    <code className="rounded-sm bg-muted px-1 font-mono text-inline-code">{children}</code>
  ),
  ul: ({ children }) => (
    <ul data-slot="conversation-list" className={`list-disc ${listStyle}`}>
      {children}
    </ul>
  ),
  ol: ({ start, children }) => (
    <ol start={start} data-slot="conversation-list" className={`list-decimal ${listStyle}`}>
      {children}
    </ol>
  ),
};

export interface ConversationMarkdownProps {
  text: string;
  appearance?: 'message' | 'document' | 'compact';
  className?: string;
  onOpenResource?: (path: string) => void;
}

export const ConversationMarkdown = memo(function ConversationMarkdown({
  text,
  appearance = 'message',
  className,
  onOpenResource,
}: ConversationMarkdownProps) {
  const open = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const path = event.currentTarget.dataset.resource;
    if (path) {
      onOpenResource?.(path);
    }
  });
  const components = useMemo<Components>(() => {
    if (!onOpenResource) {
      return markdownComponents;
    }
    const Default = markdownComponents.a as Exclude<Components['a'], string | undefined>;
    return {
      ...markdownComponents,
      a: ({ href, children }) =>
        href && canOpenResource(href) ? (
          <Link href="#" className="font-medium" data-resource={href} onClick={open}>
            {children}
          </Link>
        ) : (
          <Default href={href}>{children}</Default>
        ),
    };
  }, [onOpenResource]);
  return (
    <div
      data-slot="conversation-markdown"
      className={cn(
        'min-w-0 wrap-anywhere [&_blockquote]:border-s-2 [&_blockquote]:border-border [&_blockquote]:ps-3 [&_hr]:border-border',
        appearance === 'compact'
          ? 'baton-markdown-document space-y-1.5 text-caption leading-relaxed text-inherit'
          : appearance === 'document'
            ? 'baton-markdown-document space-y-2 text-body text-foreground'
            : 'baton-markdown-message pt-0.5 text-conversation text-foreground',
        className,
      )}
    >
      <ReactMarkdown
        components={components}
        remarkPlugins={onOpenResource ? resourcePlugins : plugins}
        disallowedElements={blockedElements}
        skipHtml
        urlTransform={onOpenResource ? resourceLink : safeLink}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
