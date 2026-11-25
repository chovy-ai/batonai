import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Spinner } from '@batonai/ui/components';
import { GitFork } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { ConversationTurnDirectory } from './conversation-turn-directory';

interface ConversationHistoryToolbarProps {
  readonly conversationId: string;
  readonly hasTurns: boolean;
  readonly loading: boolean;
  readonly error?: string;
  readonly onLocate: (index: number, turnId: string) => void;
  readonly onEarlier?: () => void;
  readonly onLater?: () => void;
  readonly onLatest?: () => void;
  readonly onOpenConversation?: (id: string) => void;
}

export const ConversationHistoryToolbar = observer(function ConversationHistoryToolbar({
  conversationId,
  hasTurns,
  loading,
  error,
  onLocate,
  onEarlier,
  onLater,
  onLatest,
  onOpenConversation,
}: ConversationHistoryToolbarProps) {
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
  const hasActions = Boolean(hasTurns || onEarlier || onLater || onLatest || error);
  if (!hasProvenance && !hasActions) {
    return null;
  }

  return (
    <div
      data-slot="conversation-context-bar"
      className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-divider px-3 py-1 text-micro text-muted-foreground"
    >
      <div className="flex min-w-0 items-center gap-2">
        {forkOrigin && (
          <span className="flex min-w-0 items-center gap-1.5">
            <GitFork className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">从已有回合分叉</span>
            {onOpenConversation && (
              <Button variant="link" size="inline" onClick={openForkSource}>
                打开来源
              </Button>
            )}
          </span>
        )}
        {parentId && (
          <span className="flex min-w-0 items-center gap-1.5">
            <GitFork className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">由「{parentTitle}」派出</span>
            {onOpenConversation && (
              <Button variant="link" size="inline" onClick={openParent}>
                打开父对话
              </Button>
            )}
          </span>
        )}
      </div>
      <div className="ms-auto flex flex-wrap items-center gap-1.5">
        {error && (
          <span role="alert" className="text-micro text-destructive">
            {error}
          </span>
        )}
        {hasTurns && (
          <ConversationTurnDirectory conversationId={conversationId} onLocate={onLocate} />
        )}
        {onEarlier && (
          <Button
            variant="subtle"
            size="xs"
            onClick={onEarlier}
            disabled={loading}
            aria-busy={loading || undefined}
          >
            {loading && <Spinner size="sm" />}
            {error ? '重试加载' : '加载较早的消息'}
          </Button>
        )}
        {onLater && (
          <Button variant="subtle" size="xs" onClick={onLater} disabled={loading}>
            加载较新的消息
          </Button>
        )}
        {onLatest && (
          <Button variant="subtle" size="xs" onClick={onLatest}>
            回到最新回合
          </Button>
        )}
      </div>
    </div>
  );
});
