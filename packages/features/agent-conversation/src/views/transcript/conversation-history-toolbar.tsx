import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ConversationOrigin, Spinner } from '@batonai/ui/components';
import { Bot, GitFork, MessageSquare } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

interface ConversationHistoryToolbarProps {
  readonly conversationId: string;
  readonly loading: boolean;
  readonly showOrigin?: boolean;
  readonly range?: { readonly start: number; readonly end: number };
  readonly error?: string;
  readonly onEarlier?: () => void;
  readonly onLater?: () => void;
  readonly onLatest?: () => void;
  readonly onOpenConversation?: (id: string) => void;
}

function originKind(parentId: string | undefined, side: unknown) {
  if (parentId) {
    return { icon: <Bot />, label: 'originSubagent' as const };
  }
  if (side) {
    return { icon: <MessageSquare />, label: 'originSide' as const };
  }
  return { icon: <GitFork />, label: 'originFork' as const };
}

export const ConversationHistoryToolbar = observer(function ConversationHistoryToolbar({
  conversationId,
  loading,
  showOrigin = true,
  range,
  error,
  onEarlier,
  onLater,
  onLatest,
  onOpenConversation,
}: ConversationHistoryToolbarProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const summary =
    service.list.summaries.get(conversationId) ?? service.conversation(conversationId)?.summary;
  const forkOrigin = summary?.fork;
  const parentId = summary?.parentConversationId;

  const openForkSource = usePersistCallback(() => {
    const id = summary?.side?.sourceConversationId ?? forkOrigin?.sourceConversationId;
    if (id) {
      onOpenConversation?.(id);
    }
  });
  const openParent = usePersistCallback(() => {
    if (parentId) {
      onOpenConversation?.(parentId);
    }
  });

  const hasProvenance = Boolean(forkOrigin || parentId || summary?.side);
  const hasActions = Boolean(onEarlier || onLater || onLatest || error);
  if (!(hasProvenance && showOrigin) && !hasActions) {
    return null;
  }

  const sourceId =
    parentId ?? summary?.side?.sourceConversationId ?? forkOrigin?.sourceConversationId;
  const sourceTitle = sourceId
    ? conversationTitle(service.list.summaries.get(sourceId)?.title)
    : '';
  const origin = originKind(parentId, summary?.side);
  const openSource = parentId ? openParent : openForkSource;
  return (
    <div data-slot="conversation-context-bar" className="baton-conversation grid min-w-0 gap-2">
      {showOrigin && sourceId && (
        <ConversationOrigin
          icon={origin.icon}
          label={t(origin.label)}
          title={sourceTitle}
          onOpen={onOpenConversation ? openSource : undefined}
        />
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
          {onEarlier && (
            <Button
              variant="outline"
              size="xs"
              onClick={onEarlier}
              disabled={loading}
              aria-busy={loading || undefined}
            >
              {loading && <Spinner size="sm" />}
              <span className="stream-control-baseline text-subtle-foreground">
                {error ? t('retryLoad') : t('loadEarlierMessages')}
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
