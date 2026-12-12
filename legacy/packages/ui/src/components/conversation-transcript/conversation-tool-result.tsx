import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CopyButton } from '../copy-button/copy-button';
import { compactToolResult } from './compact-tool-result';

interface ConversationToolResultProps {
  input?: string;
  output?: string;
  footer?: string;
}

/** Only explicit terminal state fields get semantic color; payload wording stays intact. */
function renderResult(text: string) {
  const content: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(/^\s*"(?:state|status)"\s*:\s*"([a-z_]+)"\s*,?\s*$/gim)) {
    const value = match[1]?.toLowerCase();
    const color = /^(completed|succeeded|success|passed|merged)$/.test(value ?? '')
      ? 'text-success-foreground'
      : /^(failed|error)$/.test(value ?? '')
        ? 'text-destructive'
        : undefined;
    if (!color) {
      continue;
    }
    content.push(text.slice(cursor, match.index));
    content.push(
      <span key={match.index} className={color}>
        {match[0]}
      </span>,
    );
    cursor = match.index + match[0].length;
  }
  content.push(text.slice(cursor));
  return content;
}

/** One scrollable result surface; the copied value always preserves the complete payload. */
export const ConversationToolResult = memo(function ConversationToolResult({
  input,
  output,
  footer,
}: ConversationToolResultProps) {
  const t = useTranslator(uiMessages);
  return (
    <section
      data-slot="conversation-tool-result"
      aria-label={t('conversationToolResult')}
      className="overflow-hidden rounded-lg bg-code ring-shadow-divider"
    >
      {input && (
        <header className="flex h-7 min-w-0 items-center gap-2.5 bg-code-header px-3 ring-shadow-divider-bottom [&_button]:size-3.5 [&_button]:text-muted-foreground [&_button_svg]:size-3.5">
          <span className="translate-y-[0.6px] font-mono text-stream-chip font-normal uppercase text-muted-foreground">
            {t('conversationToolInput')}
          </span>
          <code className="min-w-0 flex-1 -translate-y-[0.4px] truncate font-mono text-caption text-muted-foreground">
            {input.replace(/\s*\n\s*/g, ' ')}
          </code>
          <CopyButton value={input} label={t('copyCode')} size="icon-xs" />
        </header>
      )}
      <div className="px-3 pt-2.75 pb-[6.5px]">
        <p className="mb-[2.5px] font-mono text-stream-chip/4 font-normal uppercase text-faint-foreground">
          {t('conversationToolResult')}
        </p>
        <pre
          data-conversation-anchor=""
          className="baton-scrollbar max-h-64 -translate-y-[1.2px] overflow-auto whitespace-pre font-mono text-stream-action leading-5.25 text-muted-foreground"
        >
          {output ? renderResult(compactToolResult(output)) : t('conversationToolNoOutput')}
        </pre>
      </div>
      {footer && (
        <footer className="flex h-7 items-center px-3 font-mono text-stream-timestamp leading-4 text-faint-foreground ring-shadow-divider-top">
          <span className="-translate-y-[0.1px]">{footer}</span>
        </footer>
      )}
    </section>
  );
});
