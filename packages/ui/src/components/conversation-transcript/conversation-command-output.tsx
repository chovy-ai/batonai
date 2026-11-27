import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { CopyButton } from '../copy-button/copy-button';
import { commandOutputLines } from './command-output-lines';

interface ConversationCommandOutputProps {
  command: string;
  output?: string;
  exitCode?: number;
  failed?: boolean;
  preview?: boolean;
}

export const ConversationCommandOutput = memo(function ConversationCommandOutput({
  command,
  output,
  exitCode,
  failed,
  preview,
}: ConversationCommandOutputProps) {
  const t = useTranslator(uiMessages);
  return (
    <figure
      data-slot="conversation-command-output"
      aria-label={t('conversationToolOutput')}
      className={cn(
        'min-w-0 overflow-hidden rounded-lg bg-code',
        failed ? 'ring-shadow-danger' : 'ring-shadow-divider',
      )}
    >
      {!preview && (
        <header
          className={cn(
            'flex min-h-6.5 items-center gap-2 px-2.5 [&_button]:size-3 [&_button_svg]:size-3 font-mono text-micro text-muted-foreground ring-shadow-divider',
            failed ? 'bg-destructive-muted' : 'bg-code-header',
          )}
        >
          <span className="min-w-0 flex-1 truncate">$ {command}</span>
          {exitCode !== undefined && (
            <span
              className={
                failed
                  ? 'font-sans text-interaction font-medium text-destructive'
                  : 'text-interaction font-semibold text-success-foreground'
              }
            >
              {failed && (
                <span className="sr-only">
                  {t('conversationCommandExit', { code: exitCode })}:{' '}
                </span>
              )}
              {failed
                ? t('conversationCommandAutoExpanded')
                : t('conversationCommandExit', { code: exitCode })}
            </span>
          )}
          <CopyButton value={output ?? command} label={t('copyCode')} size="icon-xs" />
        </header>
      )}
      <pre
        className={cn(
          'baton-scrollbar max-h-56 overflow-auto overscroll-contain px-2.5 font-mono text-micro whitespace-pre',
          preview
            ? `${(output?.split('\n').length ?? 0) > 2 ? 'py-0.75' : 'py-1'} leading-4`
            : failed
              ? 'py-2.25 leading-4.5'
              : 'py-[4.5px] leading-4.25',
          'text-muted-foreground',
        )}
      >
        {commandOutputLines(
          (preview ? output?.split('\n').slice(-3).join('\n') : output) ||
            t('conversationToolNoOutput'),
          failed,
        )}
      </pre>
    </figure>
  );
});
