import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Button, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

interface ConversationHistoryToolbarProps {
  readonly sessionKey: string;
  readonly loading: boolean;
  readonly showOrigin?: boolean;
  readonly range?: { readonly start: number; readonly end: number };
  readonly error?: string;
  readonly onRetry?: () => void;
  readonly onEarlier?: () => void;
  readonly onLater?: () => void;
  readonly onLatest?: () => void;
  readonly onOpenConversation?: (id: string) => void;
}

export const ConversationHistoryToolbar = observer(function ConversationHistoryToolbar({
  sessionKey,
  loading,
  showOrigin = true,
  range,
  error,
  onRetry,
  onEarlier,
  onLater,
  onLatest,
  onOpenConversation,
}: ConversationHistoryToolbarProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const Origin = service.slots(sessionKey).history;
  const hasActions = Boolean(onEarlier || onLater || onLatest || error);
  if (!(Origin && showOrigin) && !hasActions) {
    return null;
  }

  return (
    <div data-slot="conversation-context-bar" className="baton-conversation grid min-w-0 gap-2">
      {showOrigin && Origin && (
        <Origin sessionKey={sessionKey} onOpenConversation={onOpenConversation} />
      )}
      {hasActions && (
        <div className="flex min-h-10 min-w-0 flex-wrap items-center gap-1.75 rounded-(--baton-radius-notice) bg-sidebar ps-3.5 pe-3 py-1 ring-shadow-divider text-stream-action text-muted-foreground [&_button]:stream-page-width [&_button]:justify-start [&_button]:h-6.5 [&_button]:text-caption [&_button]:px-2.75 [&_button]:rounded-full [&_button]:font-medium [&_button:last-child]:pl-3 [&_button:last-child]:pr-2.75 [&_button:last-child]:font-semibold">
          <span className="me-auto stream-result-baseline font-mono">
            {range ? t('historyRange', { start: range.start, end: range.end }) : t('historyWindow')}
          </span>
          {error && (
            <span role="alert" className="text-destructive">
              {error}
            </span>
          )}
          {onRetry && (
            <Button
              variant="outline"
              size="xs"
              onClick={onRetry}
              disabled={loading}
              aria-busy={loading || undefined}
            >
              {loading && <Spinner size="sm" />}
              <span className="stream-control-baseline text-subtle-foreground">
                {t('retryLoad')}
              </span>
            </Button>
          )}
          {onEarlier && onEarlier !== onRetry && (
            <Button
              variant="outline"
              size="xs"
              onClick={onEarlier}
              disabled={loading}
              aria-busy={loading || undefined}
            >
              {loading && !onRetry && <Spinner size="sm" />}
              <span className="stream-control-baseline text-subtle-foreground">
                {t('loadEarlierMessages')}
              </span>
            </Button>
          )}
          {onLater && (
            <Button variant="outline" size="xs" onClick={onLater} disabled={loading}>
              <span className="stream-control-baseline text-subtle-foreground">
                {t('loadLaterMessages')}
              </span>
            </Button>
          )}
          {onLatest && (
            <Button variant="default" size="xs" onClick={onLatest}>
              <span className="stream-control-baseline">{t('backToLatestTurn')}</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
});
