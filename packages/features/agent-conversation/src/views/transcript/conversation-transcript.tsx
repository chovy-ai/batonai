import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationTurnNavigator,
  ConversationViewport,
  type ConversationViewportHandle,
  Empty,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type UIEvent, useMemo, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { formatMessageTimestamp } from '../conversation-presentation';
import { conversationDetailState } from '../conversation-view-state';
import { conversationMessages } from '../i18n';
import { ConversationHistoryToolbar } from './conversation-history-toolbar';
import { ConversationPendingMessages } from './conversation-pending-messages';
import { ConversationTurnDirectory } from './conversation-turn-directory';
import { ConversationTurnPanel } from './conversation-turn-panel';
import { useConversationHistory } from './use-conversation-history';

interface ConversationTranscriptProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly onOpenConversation?: (id: string) => void;
  readonly turnDirectoryOpen?: boolean;
  readonly onTurnDirectoryOpenChange?: (open: boolean) => void;
}

const pendingRow = 'pending-messages';

export const ConversationTranscript = observer(function ConversationTranscript({
  conversationId,
  tabScope,
  onOpenConversation,
  turnDirectoryOpen = false,
  onTurnDirectoryOpenChange,
}: ConversationTranscriptProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const view = conversationDetailState(tabScope, conversationId);
  const viewport = useRef<ConversationViewportHandle>(null);
  const history = useConversationHistory(conversationId, tabScope, viewport);
  const initialScroll = useRef(view.scrollTop);
  const saveScroll = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    view.scrollTop =
      element.scrollHeight - element.clientHeight - element.scrollTop <= 24
        ? undefined
        : element.scrollTop;
  });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadOlder = usePersistCallback(async () => {
    setLoadingOlder(true);
    try {
      await service.loadOlder(conversationId);
    } finally {
      setLoadingOlder(false);
    }
  });
  const renderTurn = useMemo(
    () => (turnId: string, preservePosition: (detachFromEnd: boolean) => void) =>
      turnId === pendingRow ? (
        <ConversationPendingMessages conversationId={conversationId} />
      ) : (
        <ConversationTurnPanel
          conversationId={conversationId}
          turnId={turnId}
          preservePosition={preservePosition}
          onOpenConversation={onOpenConversation}
        />
      ),
    [conversationId, onOpenConversation],
  );
  const range = history.range;
  const ordered = conversation?.orderedTurnIds;
  const recent = conversation?.recentTurnIds;
  const turns = conversation?.turns;
  const windowIds =
    range &&
    ordered?.filter((id) => {
      const index = turns?.get(id)?.turn.index ?? 0;
      return index >= range.start && (!range.hasLater || index <= range.end);
    });
  const showingHistory = Boolean(windowIds?.length);
  const turnIds = showingHistory && windowIds ? windowIds : recent;
  const hasPending = Boolean(conversation?.pending.size) && (!showingHistory || !range?.hasLater);
  const rows = useMemo(
    () => [...(turnIds ?? []), ...(hasPending ? [pendingRow] : [])],
    [turnIds, hasPending],
  );
  const items = (turnIds ?? []).map((id, index) => {
    const turn = conversation?.turns.get(id);
    const messageId = turn?.messageIds[0];
    const messageText = messageId
      ? conversation?.messages.get(messageId)?.message.text.replace(/\s+/g, ' ').trim()
      : undefined;
    const finalText = turn?.finalItemId
      ? conversation?.items.get(turn.finalItemId)?.text.replace(/\s+/g, ' ').trim()
      : undefined;
    const timestamp = formatMessageTimestamp(turn?.turn.completedAt ?? turn?.turn.startedAt);
    return {
      id,
      summary: messageText?.slice(0, 120) || t('turnNumber', { index: index + 1 }),
      detail: finalText ? finalText.slice(0, 96) : timestamp,
    };
  });
  const navigation = useMemo(
    () => (activeId: string | undefined, locate: (id: string, focus: boolean) => void) => (
      <ConversationTurnNavigator items={items} activeId={activeId} onLocate={locate} />
    ),
    [items],
  );
  if (!conversation) {
    return null;
  }
  const error = history.error ?? conversation.olderError?.message;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {onTurnDirectoryOpenChange && (
        <ConversationTurnDirectory
          conversationId={conversationId}
          open={turnDirectoryOpen}
          onOpenChange={onTurnDirectoryOpenChange}
          onLocate={history.locate}
        />
      )}
      <ConversationHistoryToolbar
        conversationId={conversationId}
        loading={loadingOlder || history.loading}
        error={error}
        onOpenConversation={onOpenConversation}
        onEarlier={
          showingHistory
            ? range?.hasEarlier
              ? history.earlier
              : undefined
            : conversation.hasOlderTurns
              ? loadOlder
              : undefined
        }
        onLater={showingHistory && range?.hasLater ? history.later : undefined}
        onLatest={showingHistory ? history.latest : undefined}
      />
      <div className="min-h-0 flex-1">
        <ConversationViewport
          ref={viewport}
          label={t('conversationMessagesRegion')}
          itemIds={rows}
          virtualized={rows.length > 40}
          renderItem={renderTurn}
          initialScrollTop={initialScroll.current}
          onScroll={saveScroll}
          renderNavigation={items.length > 1 ? navigation : undefined}
          empty={conversation.sync.status !== 'error' && <Empty title={t('noMessagesYet')} />}
        />
      </div>
    </div>
  );
});
