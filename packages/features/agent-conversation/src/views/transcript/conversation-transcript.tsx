import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationStreamState,
  ConversationTurnNavigator,
  ConversationViewport,
  type ConversationViewportHandle,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type UIEvent, useMemo, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { formatMessageTimestamp, formatTurnDuration } from '../conversation-presentation';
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
  readonly showOrigin?: boolean;
  readonly onOpenConversation?: (id: string) => void;
  readonly turnDirectoryOpen?: boolean;
  readonly onTurnDirectoryOpenChange?: (open: boolean) => void;
}

const pendingRow = 'pending-messages';

export const ConversationTranscript = observer(function ConversationTranscript({
  conversationId,
  tabScope,
  showOrigin = true,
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
      ? conversation?.messages
          .get(messageId)
          ?.message.text.replace(/^(?:>[^\n]*\n|\n)+/, '')
          .replace(/\s+/g, ' ')
          .trim()
      : undefined;
    const finalText = turn?.finalItemId
      ? conversation?.items.get(turn.finalItemId)?.text.replace(/\s+/g, ' ').trim()
      : undefined;
    const timestamp = formatMessageTimestamp(turn?.turn.completedAt ?? turn?.turn.startedAt);
    const duration = formatTurnDuration(turn?.turn.startedAt, turn?.turn.completedAt);
    const paths = new Set(
      turn?.rows.flatMap((row) =>
        row.type === 'tool_group'
          ? row.ids.flatMap(
              (itemId) =>
                conversation?.items.get(itemId)?.data.changes?.map((change) => change.path) ?? [],
            )
          : [],
      ),
    );
    const work = [
      duration && t('workedFor', { duration }),
      paths.size > 0 && t('workFiles', { count: paths.size }),
    ]
      .filter(Boolean)
      .join(' · ');
    const title = t('turnNumber', { index: turn?.turn.index ?? index + 1 });
    return {
      id,
      summary: messageText ? `${title} · ${messageText.slice(0, 120)}` : title,
      detail: work || finalText?.slice(0, 96),
      timestamp,
      running: turn?.turn.status === 'running',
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
      <div className="baton-conversation-column w-full max-w-(--baton-conversation-width) px-5 empty:hidden has-[>[data-slot]]:pt-2.5">
        <ConversationHistoryToolbar
          showOrigin={showOrigin}
          conversationId={conversationId}
          loading={loadingOlder || history.loading}
          range={range}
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
      </div>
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
          empty={
            conversation.sync.status !== 'error' && (
              <ConversationStreamState
                state="empty"
                title={t('noMessagesYet')}
                description={t('sendPromptToStart')}
              />
            )
          }
        />
      </div>
    </div>
  );
});
