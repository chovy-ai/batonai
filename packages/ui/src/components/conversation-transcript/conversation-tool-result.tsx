import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CopyButton } from '../copy-button/copy-button';
import { compactToolResult } from './compact-tool-result';

interface ConversationToolResultProps {
  input?: string;
  output?: string;
  footer?: string;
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
        <header className="flex h-6.5 min-w-0 items-center gap-2.5 bg-code-header px-2.5 ring-shadow-divider">
          <span className="font-mono text-stream-chip font-semibold uppercase text-muted-foreground">
            {t('conversationToolInput')}
          </span>
          <code className="min-w-0 flex-1 truncate font-mono text-interaction text-foreground">
            {input.replace(/\s*\n\s*/g, ' ')}
          </code>
          <CopyButton value={input} label={t('copyCode')} size="icon-xs" />
        </header>
      )}
      <div className="px-2.5 py-1.5">
        <p className="mb-1 font-mono text-stream-chip font-semibold uppercase text-muted-foreground">
          {t('conversationToolResult')}
        </p>
        <pre className="baton-scrollbar max-h-64 overflow-auto whitespace-pre font-mono text-micro leading-4.5 text-foreground">
          {output ? compactToolResult(output) : t('conversationToolNoOutput')}
        </pre>
      </div>
      {footer && (
        <footer className="px-2.5 py-1 font-mono text-interaction leading-4 text-muted-foreground ring-shadow-divider">
          {footer}
        </footer>
      )}
    </section>
  );
});
