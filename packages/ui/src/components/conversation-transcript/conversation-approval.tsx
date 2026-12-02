import { type CSSProperties, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, ShieldWarning } from '../../icons';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Button } from '../button/button';

export interface ConversationApprovalProps {
  title: string;
  command?: string;
  cwd?: string;
  paths?: readonly string[];
  error?: string;
  answering?: boolean;
  disabled?: boolean;
  inline?: boolean;
  compact?: boolean;
  position?: string;
  onApprove?: () => void;
  onDecline?: () => void;
  onApproveSession?: () => void;
}

function renderActions(
  {
    onApprove,
    onDecline,
    onApproveSession,
    answering,
    disabled,
  }: Pick<
    ConversationApprovalProps,
    'onApprove' | 'onDecline' | 'onApproveSession' | 'answering' | 'disabled'
  >,
  t: typeof uiMessages.t,
) {
  return (
    <div className="ms-auto flex shrink-0 items-center gap-2 [&>button]:h-6.5 [&>button]:w-[calc-size(max-content,round(nearest,size,1px))] [&>button]:justify-start [&>button]:px-2.75 [&>button]:text-caption [&>button:last-child]:px-3 [&>button>span]:-translate-y-[0.4px] [&>button:not(:last-child)>span]:-translate-y-[1.4px] [&>button[data-approval-action=session]]:mr-0.5 [&>button[data-approval-action=session]]:px-0">
      {onApproveSession && (
        <Button
          data-approval-action="session"
          size="xs"
          variant="ghost"
          onClick={onApproveSession}
          disabled={answering || disabled}
        >
          <span className="-translate-y-px text-muted-foreground">
            {t('conversationAllowSession')}
          </span>
        </Button>
      )}
      {onDecline && (
        <Button
          data-approval-action="deny"
          size="xs"
          variant="outline"
          onClick={onDecline}
          disabled={answering || disabled}
        >
          <span className="-translate-y-px text-subtle-foreground">{t('conversationDeny')}</span>
        </Button>
      )}
      {onApprove && (
        <Button
          data-approval-action="allow"
          size="xs"
          variant="default"
          onClick={onApprove}
          disabled={answering || disabled}
          aria-busy={answering || undefined}
        >
          <span className="font-semibold">{t('conversationAllowOnce')}</span>
        </Button>
      )}
    </div>
  );
}

export const ConversationApproval = memo(function ConversationApproval({
  title,
  command,
  cwd,
  paths,
  error,
  answering,
  disabled,
  inline,
  compact,
  position,
  onApprove,
  onDecline,
  onApproveSession,
}: ConversationApprovalProps) {
  const t = useTranslator(uiMessages);
  const multiline = command?.includes('\n');
  const actionWidths = {
    '--approval-deny-width': `${Math.round(streamTextAdvance(t('conversationDeny'), 12, 500) + (compact ? 20 : 22))}px`,
    '--approval-allow-width': `${Math.round(streamTextAdvance(t('conversationAllowOnce'), 12, 600) + (compact ? 22 : 24))}px`,
  } as CSSProperties;
  if (compact) {
    return (
      <fieldset
        data-slot="conversation-approval-bar"
        aria-label={title}
        style={actionWidths}
        className="baton-conversation flex min-h-10 min-w-0 items-center gap-2 bg-background px-3.5 ring-shadow-divider first:rounded-t-lg last:rounded-b-lg [&_button[data-approval-action=deny]]:w-(--approval-deny-width) [&_button[data-approval-action=allow]]:w-(--approval-allow-width)"
      >
        <ShieldWarning size={14} className="shrink-0 text-warning-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 -translate-y-[0.6px] truncate text-stream-label font-medium">
          {position && `${position} · `}
          {title}
        </span>
        <div className="flex shrink-0 items-center gap-2 [&>button]:h-6 [&>button]:justify-start [&>button]:w-[calc-size(max-content,round(nearest,size,1px))] [&>button]:px-2.5 [&>button]:text-caption [&>button:last-child]:pl-2.75 [&>button:last-child]:pr-2.5">
          <Button
            data-approval-action="deny"
            size="xs"
            variant="outline"
            onClick={onDecline}
            disabled={answering}
          >
            <span className="-translate-y-[1.4px] text-subtle-foreground">
              {t('conversationDeny')}
            </span>
          </Button>
          <Button
            data-approval-action="allow"
            size="xs"
            variant="default"
            onClick={onApprove}
            disabled={answering}
          >
            <span className="-translate-y-[1.4px] font-semibold">{t('conversationAllowOnce')}</span>
          </Button>
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset
      data-slot="conversation-approval-bar"
      aria-label={title}
      aria-busy={answering || undefined}
      data-inline={inline || undefined}
      data-multiline={multiline || undefined}
      style={actionWidths}
      className="baton-conversation grid min-w-0 gap-2.25 rounded-(--baton-radius-sheet) bg-sidebar px-3.5 pt-2.25 pb-2.5 ring-shadow-warning data-[inline=true]:bg-transparent data-[inline=true]:px-1 data-[inline=true]:py-1 data-[inline=true]:shadow-none [&_button[data-approval-action=deny]]:w-(--approval-deny-width) [&_button[data-approval-action=allow]]:w-(--approval-allow-width)"
    >
      <div className="flex min-h-6.5 min-w-0 flex-wrap items-center gap-2">
        <ShieldWarning size={16} aria-hidden="true" className="shrink-0 text-warning-foreground" />
        <span
          className={`min-w-0 -translate-y-[0.4px] truncate font-semibold ${multiline ? '-translate-y-[1.4px] text-stream-label' : 'text-stream-title'}`}
        >
          {title}
        </span>
        {cwd && !compact && (
          <code className="flex h-5.25 items-center rounded-(--baton-radius-thumbnail) bg-muted px-1.25 font-mono text-stream-timestamp font-semibold text-muted-foreground">
            {cwd.split('/').filter(Boolean).at(-1)}
          </code>
        )}
        {renderActions({ onApprove, onDecline, onApproveSession, answering, disabled }, t)}
      </div>
      {!compact && command && (
        <div className="relative min-w-0">
          <pre
            className={`baton-scrollbar max-h-28 overflow-auto rounded-md bg-code px-2.5 font-mono whitespace-pre ring-shadow-divider ${multiline ? 'py-1.5 text-stream-action/5.25' : 'py-1.75 text-stream-label/5'}`}
          >
            <code className={multiline ? 'block -translate-y-px' : undefined}>
              {multiline ? command : `$ ${command}`}
            </code>
          </pre>
          {multiline && (
            <span className="absolute end-2.5 top-1.5 font-mono text-stream-chip/5.25 text-faint-foreground">
              {t('conversationCommandLines', { count: command.split('\n').length })}
            </span>
          )}
        </div>
      )}
      {!compact && Boolean(paths?.length) && (
        <p className="flex min-w-0 translate-y-px items-center gap-1.75 px-0.5 font-mono text-caption/4 text-muted-foreground">
          <span
            className="shrink-0 font-sans font-semibold text-faint-foreground"
            style={{ width: streamTextAdvance(t('conversationApprovalPaths'), 12, 600) }}
          >
            {t('conversationApprovalPaths')}
          </span>
          <span className="truncate">{paths?.join('  ·  ')}</span>
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="flex items-center gap-1.75 px-0.5 text-caption leading-3.5 text-destructive"
        >
          <CircleAlert size={14} aria-hidden="true" />
          {error}
        </p>
      )}
    </fieldset>
  );
});
