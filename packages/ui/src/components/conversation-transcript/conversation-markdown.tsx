import { type MouseEvent, memo, useMemo } from 'react';
import ReactMarkdown, { type Components, defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { CodeBlock } from '../code-block/code-block';
import { Link } from '../link/link';
import { codeFenceMetadata } from './code-fence-metadata';
import { remarkResourcePaths } from './remark-resource-paths';
import { useStreamMarkdownChunks } from './stream-markdown-chunks';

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
        {...codeFenceMetadata(code.data?.meta)}
        language={language ? String(language).slice(9) : undefined}
        appearance="frameless"
      />
    );
  },
  table: ({ children }) => (
    <div className="baton-scrollbar overflow-x-auto">
      <table className="w-full table-fixed border-collapse overflow-hidden rounded-lg text-stream-action/4 mt-2.5 mb-3 ring-shadow-divider [&_tr]:ring-shadow-divider [&_thead]:bg-sidebar [&_td]:px-3.5 [&_td]:py-2.25 [&_tbody>tr:first-child>td]:pt-2.5 [&_tbody>tr:first-child>td]:pb-2 [&_th]:px-3.5 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_th]:text-subtle-foreground [&_th:first-child]:w-[30.154%] [&_th:nth-child(2)]:w-[31.385%] [&_td:not(:first-child)]:text-muted-foreground [&_code]:bg-transparent [&_code]:p-0 [&_code]:inline [&_code]:h-auto [&_code]:align-baseline [&_code]:shadow-none">
        {children}
      </table>
    </div>
  ),
  code: ({ children }) => (
    <code className="stream-inline-code ring-shadow-stream-code">{children}</code>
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

const documentComponents: Components = {
  ...markdownComponents,
  code: ({ children }) => (
    <code className="rounded-sm bg-muted px-1 font-mono text-micro">{children}</code>
  ),
};

export interface ConversationMarkdownProps {
  text: string;
  appearance?: 'message' | 'document' | 'compact' | 'prompt';
  className?: string;
  onOpenResource?: (path: string) => void;
  /** Only newly appended rendered text fades in; existing text and code stay stable. */
  streaming?: boolean;
}

export const ConversationMarkdown = memo(function ConversationMarkdown({
  text,
  appearance = 'message',
  className,
  onOpenResource,
  streaming = false,
}: ConversationMarkdownProps) {
  const streamPlugins = useStreamMarkdownChunks(text, streaming);
  const open = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const path = event.currentTarget.dataset.resource;
    if (path) {
      onOpenResource?.(path);
    }
  });
  const components = useMemo<Components>(() => {
    const base = appearance === 'document' ? documentComponents : markdownComponents;
    if (!onOpenResource) {
      return base;
    }
    const Default = base.a as Exclude<Components['a'], string | undefined>;
    return {
      ...base,
      a: ({ href, children }) =>
        href && canOpenResource(href) ? (
          <Link
            href="#"
            className="font-mono text-stream-detail font-medium"
            data-resource={href}
            onClick={open}
          >
            {children}
          </Link>
        ) : (
          <Default href={href}>{children}</Default>
        ),
    };
  }, [appearance, onOpenResource]);
  return (
    <div
      data-slot="conversation-markdown"
      className={cn(
        'min-w-0 wrap-anywhere selection:bg-link/16 [&_blockquote]:shadow-quote [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground [&_hr]:h-px [&_hr]:border-0 [&_hr]:ring-shadow-divider-top',
        appearance !== 'document' && 'baton-conversation',
        appearance === 'compact'
          ? "baton-markdown-document space-y-1.75 text-label leading-5.25 [&_[data-slot=conversation-list]]:ps-2 [&>ul]:list-inside [&>ul]:space-y-0.75 [&>ul>li::marker]:content-['•_'] [&>ul>li:has(code)]:mb-1.25 [&_code]:px-1.5 [&_code]:mx-[2.375px] text-inherit"
          : appearance === 'document'
            ? 'baton-markdown-document space-y-2 text-body text-foreground'
            : appearance === 'prompt'
              ? 'baton-markdown-document space-y-2 text-body [&_p]:whitespace-pre-wrap'
              : "baton-markdown-message text-conversation text-foreground [&>ul[data-slot=conversation-list]]:list-inside [&>ul>li::marker]:content-['•_'] [&>ul_code]:mx-0.5 [&>ul[data-slot=conversation-list]]:ps-0 [&>[data-slot=conversation-list]]:text-conversation [&>[data-slot=conversation-list]]:leading-6 [&>[data-slot=conversation-list]]:text-subtle-foreground",
        className,
      )}
    >
      <ReactMarkdown
        components={components}
        remarkPlugins={onOpenResource ? resourcePlugins : plugins}
        rehypePlugins={streamPlugins}
        disallowedElements={blockedElements}
        skipHtml
        urlTransform={onOpenResource ? resourceLink : safeLink}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
