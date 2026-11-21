import { memo } from 'react';
import ReactMarkdown, { type Components, defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CodeBlock } from '../code-block/code-block';

const plugins = [remarkGfm];
const blockedElements = ['img'];
const listSurface =
  'space-y-2 rounded-lg border border-border/70 bg-muted py-2.5 ps-8 pe-4 marker:text-muted-foreground [&_:is(ul,ol)]:mt-1.5 [&_:is(ul,ol)]:border-0 [&_:is(ul,ol)]:bg-transparent [&_:is(ul,ol)]:py-0 [&_:is(ul,ol)]:ps-5 [&_li>p+p]:mt-2';

function safeLink(url: string): string {
  return /^(https?:\/\/|mailto:)/i.test(url) ? defaultUrlTransform(url) : '';
}

const markdownComponents: Components = {
  a: ({ href, children }) =>
    href ? (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="font-medium text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {children}
      </a>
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
    return <CodeBlock code={text} language={language ? String(language).slice(9) : undefined} />;
  },
  table: ({ children }) => (
    <div className="baton-scrollbar overflow-x-auto">
      <table className="w-full border-collapse text-label [&_td]:border-b [&_th]:border-b [&_td]:border-border [&_th]:border-border [&_td]:p-2 [&_th]:p-2 [&_th]:text-left">
        {children}
      </table>
    </div>
  ),
  code: ({ children }) => (
    <code className="rounded-sm bg-muted px-1 font-mono text-caption">{children}</code>
  ),
  ul: ({ children }) => (
    <ul data-slot="conversation-list" className={`list-disc ${listSurface}`}>
      {children}
    </ul>
  ),
  ol: ({ start, children }) => (
    <ol start={start} data-slot="conversation-list" className={`list-decimal ${listSurface}`}>
      {children}
    </ol>
  ),
};

export interface ConversationMarkdownProps {
  text: string;
}

export const ConversationMarkdown = memo(function ConversationMarkdown({
  text,
}: ConversationMarkdownProps) {
  return (
    <div
      data-slot="conversation-markdown"
      className="min-w-0 space-y-2 text-body text-foreground [overflow-wrap:anywhere] [&_blockquote]:border-s-2 [&_blockquote]:border-border [&_blockquote]:ps-3 [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_hr]:border-border"
    >
      <ReactMarkdown
        components={markdownComponents}
        remarkPlugins={plugins}
        disallowedElements={blockedElements}
        skipHtml
        urlTransform={safeLink}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
