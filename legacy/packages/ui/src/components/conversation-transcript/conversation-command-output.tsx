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
            'flex min-h-6.5 items-center gap-2.5 px-3 [&_button]:size-3.5 [&_button_svg]:size-3.5 font-mono text-caption text-muted-foreground [&>span:first-child]:-translate-y-[0.4px] ring-shadow-divider',
            failed
              ? 'bg-(--baton-stream-command-failed-header) [&>span:nth-child(2)]:-translate-y-[0.6px]'
              : 'bg-code-header [&>span:nth-child(2)]:translate-y-[0.6px]',
          )}
        >
          <span className="min-w-0 max-h-28 flex-1 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere]">
            $ {command}
          </span>
          {exitCode !== undefined && (
            <span
              className={
                failed
                  ? 'font-sans text-stream-timestamp font-normal text-destructive'
                  : 'text-interaction font-normal text-success-foreground'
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
          <CopyButton value={command} label={t('conversationCopyCommand')} size="icon-xs" />
          {output && (
            <CopyButton value={output} label={t('conversationCopyOutput')} size="icon-xs" />
          )}
        </header>
      )}
      <pre
        data-conversation-anchor={preview ? undefined : ''}
        className={cn(
          'baton-scrollbar max-h-56 overflow-auto overscroll-contain px-3 font-mono text-label whitespace-pre',
          preview ? 'py-1 leading-4.75' : failed ? 'pt-2 pb-2.25 leading-5.25' : 'py-1.5 leading-5',
          'text-muted-foreground [&>span]:relative',
          failed || preview ? '[&>span]:top-[0.4px]' : '[&>span]:top-[1.4px]',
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
