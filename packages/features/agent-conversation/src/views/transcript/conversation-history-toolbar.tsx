import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Spinner } from '@batonai/ui/components';
import { GitFork } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

interface ConversationHistoryToolbarProps {
  readonly conversationId: string;
  readonly loading: boolean;
  readonly error?: string;
  readonly onEarlier?: () => void;
  readonly onLater?: () => void;
  readonly onLatest?: () => void;
  readonly onOpenConversation?: (id: string) => void;
}

export const ConversationHistoryToolbar = observer(function ConversationHistoryToolbar({
  conversationId,
  loading,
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
  const parentTitle = parentId
    ? conversationTitle(service.list.summaries.get(parentId)?.title)
    : '';

  const openForkSource = usePersistCallback(() => {
    if (forkOrigin) {
      onOpenConversation?.(forkOrigin.sourceConversationId);
    }
  });
  const openParent = usePersistCallback(() => {
    if (parentId) {
      onOpenConversation?.(parentId);
    }
  });

  const hasProvenance = Boolean(forkOrigin || parentId);
  const hasActions = Boolean(onEarlier || onLater || onLatest || error);
  if (!hasProvenance && !hasActions) {
    return null;
  }

  return (
    <div
      data-slot="conversation-context-bar"
      className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-divider bg-sidebar px-3 py-1 text-micro text-muted-foreground"
    >
      <div className="flex min-w-0 items-center gap-2">
        {forkOrigin && (
          <span className="flex min-w-0 items-center gap-1.5 [&>button]:text-micro">
            <GitFork className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{t('forkedFromTurn')}</span>
            {onOpenConversation && (
              <Button variant="link" size="inline" onClick={openForkSource}>
                {t('openSource')}
              </Button>
            )}
          </span>
        )}
        {parentId && (
          <span className="flex min-w-0 items-center gap-1.5 [&>button]:text-micro">
            <GitFork className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{t('delegatedFromParent', { title: parentTitle })}</span>
            {onOpenConversation && (
              <Button variant="link" size="inline" onClick={openParent}>
                {t('openParentConversation')}
              </Button>
            )}
          </span>
        )}
      </div>
      <div className="ms-auto flex flex-wrap items-center gap-1.5 [&>button]:h-5 [&>button]:px-2 [&>button]:text-micro [&>button]:text-muted-foreground [&>button]:hover:text-foreground">
        {error && (
          <span role="alert" className="text-micro text-destructive">
            {error}
          </span>
        )}
        {onEarlier && (
          <Button
            variant="pill"
            size="xs"
            onClick={onEarlier}
            disabled={loading}
            aria-busy={loading || undefined}
          >
            {loading && <Spinner size="sm" />}
            {error ? t('retryLoad') : t('loadEarlierMessages')}
          </Button>
        )}
        {onLater && (
          <Button variant="pill" size="xs" onClick={onLater} disabled={loading}>
            {t('loadLaterMessages')}
          </Button>
        )}
        {onLatest && (
          <Button variant="pill" size="xs" onClick={onLatest}>
            {t('backToLatestTurn')}
          </Button>
        )}
      </div>
    </div>
  );
});
