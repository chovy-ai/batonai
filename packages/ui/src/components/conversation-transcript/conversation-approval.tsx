import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, ShieldWarning } from '../../icons';
import { Button } from '../button/button';

export interface ConversationApprovalProps {
  title: string;
  command?: string;
  cwd?: string;
  paths?: readonly string[];
  error?: string;
  answering?: boolean;
  compact?: boolean;
  position?: string;
  onApprove: () => void;
  onDecline: () => void;
  onApproveSession?: () => void;
}

export const ConversationApproval = memo(function ConversationApproval({
  title,
  command,
  cwd,
  paths,
  error,
  answering,
  compact,
  position,
  onApprove,
  onDecline,
  onApproveSession,
}: ConversationApprovalProps) {
  const t = useTranslator(uiMessages);
  const multiline = command?.includes('\n');
  if (compact) {
    return (
      <section
        data-slot="conversation-approval-bar"
        aria-label={title}
        className="baton-conversation flex min-h-8.5 min-w-0 items-center gap-1.75 bg-background px-3 ring-shadow-divider first:rounded-t-lg last:rounded-b-lg"
      >
        <ShieldWarning
          size={12.5}
          className="shrink-0 text-warning-foreground"
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate text-stream-detail font-medium">
          {position && `${position} · `}
          {title}
        </span>
        <div className="flex shrink-0 items-center gap-3.5 [&>button]:h-6 [&>button]:px-0 [&>button]:text-micro">
          <Button size="xs" variant="ghost" onClick={onApprove} disabled={answering}>
            <span className="font-semibold">{t('conversationAllowOnce')}</span>
          </Button>
          <Button size="xs" variant="ghost" onClick={onDecline} disabled={answering}>
            <span className="text-muted-foreground">{t('conversationDeny')}</span>
          </Button>
        </div>
      </section>
    );
  }
  return (
    <section
      data-slot="conversation-approval-bar"
      aria-label={title}
      data-multiline={multiline || undefined}
      className="baton-conversation grid min-w-0 gap-2 rounded-(--baton-radius-sheet) bg-sidebar px-3 pt-1.5 pb-2.75 data-multiline:gap-1.75 data-multiline:pt-2 data-multiline:pb-2.5 ring-shadow-warning"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.75">
        <ShieldWarning size={14} aria-hidden="true" className="shrink-0 text-warning-foreground" />
        <span
          className={`min-w-0 truncate font-semibold ${multiline ? 'text-caption' : 'text-stream-label'}`}
        >
          {title}
        </span>
        {cwd && !compact && (
          <code className="flex h-4.25 items-center rounded-sm bg-muted px-1.5 text-[9.5px] font-semibold text-muted-foreground">
            {cwd.split('/').filter(Boolean).at(-1)}
          </code>
        )}
        <div className="ms-auto flex shrink-0 items-center gap-1.75 [&>button]:h-5.75 [&>button]:px-2.75 [&>button]:text-micro">
          {onApproveSession && !compact && !multiline && (
            <Button size="xs" variant="ghost" onClick={onApproveSession} disabled={answering}>
              <span className="text-muted-foreground">{t('conversationAllowSession')}</span>
            </Button>
          )}
          <Button size="xs" variant="outline" onClick={onDecline} disabled={answering}>
            <span className="text-subtle-foreground">{t('conversationDeny')}</span>
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={onApprove}
            disabled={answering}
            aria-busy={answering || undefined}
          >
            <span className="font-semibold">{t('conversationAllowOnce')}</span>
          </Button>
        </div>
      </div>
      {!compact && command && (
        <div className="relative min-w-0">
          <pre
            className={`baton-scrollbar max-h-28 overflow-auto rounded-md bg-code px-2.5 font-mono whitespace-pre ring-shadow-divider ${multiline ? 'px-2 py-1.75 text-micro/4.25' : 'py-1.5 text-stream-detail/4.5'}`}
          >
            {multiline ? command : `$ ${command}`}
          </pre>
          {multiline && (
            <span className="absolute end-2 top-1.75 font-mono text-stream-chip text-faint-foreground">
              {t('conversationCommandLines', { count: command.split('\n').length })}
            </span>
          )}
        </div>
      )}
      {!compact && Boolean(paths?.length) && (
        <p className="flex min-w-0 items-center gap-1.5 px-0.5 font-mono text-[10.5px]/4 text-muted-foreground">
          <span className="font-sans font-semibold text-faint-foreground">
            {t('conversationApprovalPaths')}
          </span>
          <span className="truncate">{paths?.join('  ·  ')}</span>
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="-mt-0.5 flex items-center gap-1.5 px-0.5 text-micro leading-3.5 text-destructive"
        >
          <CircleAlert size={12} aria-hidden="true" />
          {error}
        </p>
      )}
    </section>
  );
});
