import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import {
  ConversationStreamState,
  ConversationTurnNavigator,
  ConversationViewport,
  type ConversationViewportHandle,
  type ConversationViewportPosition,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type RefObject, useLayoutEffect, useMemo, useRef } from 'react';
import { ISessionBaseService, type SessionSlots } from '../../session-base/session-base.interface';
import { conversationDetailState } from '../conversation-view-state';
import { conversationMessages } from '../i18n';
import { ConversationQueue } from '../queue/conversation-queue';
import { ConversationFind } from './conversation-find';
import { ConversationHistoryToolbar } from './conversation-history-toolbar';
import { ConversationPendingMessages } from './conversation-pending-messages';
import { conversationTranscriptWindow } from './conversation-transcript-window';
import { ConversationTurnDirectory } from './conversation-turn-directory';
import { conversationTurnNavigation } from './conversation-turn-navigation';
import { ConversationTurnPanel } from './conversation-turn-panel';
import { useConversationFindLocation } from './use-conversation-find-location';
import { conversationHistoryActions, useConversationHistory } from './use-conversation-history';

export interface SessionTranscriptProps {
  readonly readOnly?: boolean;
  readonly slots?: SessionSlots;
  readonly sessionKey: string;
  readonly tabScope: object;
  readonly editorRef?: RefObject<ComposerEditorHandle | null>;
  readonly onTransferQueued?: (submissionId: string, revision: number) => void;
  readonly showOrigin?: boolean;
  readonly onOpenConversation?: (id: string) => void;
  readonly onOpenDelegation?: (taskId: string) => void;
  readonly turnDirectoryOpen?: boolean;
  readonly onTurnDirectoryOpenChange?: (open: boolean) => void;
}

const pendingRow = 'pending-messages';
const queueRow = 'queued-messages';

export const ConversationTranscript = observer(function ConversationTranscript({
  sessionKey,
  slots,
  readOnly,
  tabScope,
  editorRef,
  onTransferQueued,
  showOrigin = true,
  onOpenConversation,
  onOpenDelegation,
  turnDirectoryOpen = false,
  onTurnDirectoryOpenChange,
}: SessionTranscriptProps) {
  const localEditorRef = useRef<ComposerEditorHandle>(null);
  const queueEditorRef = editorRef ?? localEditorRef;
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const conversation = service.session(sessionKey);
  useLayoutEffect(() => {
    if (!slots) {
      return;
    }
    const hold = service.registerSlots(sessionKey, slots);
    return () => hold.dispose();
  }, [service, sessionKey, slots]);
  const view = conversationDetailState(tabScope, sessionKey);
  const viewport = useRef<ConversationViewportHandle>(null);
  const { match, detach, locate } = useConversationFindLocation(viewport);
  const history = useConversationHistory(sessionKey, tabScope, viewport);
  const savePosition = usePersistCallback((position: ConversationViewportPosition | undefined) => {
    view.position = position;
  });
  const loadOlder = usePersistCallback(() => {
    viewport.current?.preservePosition(true);
    void service.loadOlder(sessionKey);
  });
  const renderTurn = useMemo(
    () => (turnId: string, preservePosition: ConversationViewportHandle['preservePosition']) =>
      turnId === queueRow ? (
        <ConversationQueue
          sessionKey={sessionKey}
          readOnly={readOnly}
          editorRef={queueEditorRef}
          onTransfer={onTransferQueued}
        />
      ) : turnId === pendingRow ? (
        <ConversationPendingMessages sessionKey={sessionKey} />
      ) : (
        <ConversationTurnPanel
          sessionKey={sessionKey}
          readOnly={readOnly}
          turnId={turnId}
          preservePosition={preservePosition}
          workDisclosures={view.workDisclosures}
          revealedBodyId={match?.turnId === turnId ? match.bodyId : undefined}
          onOpenConversation={onOpenConversation}
          onOpenDelegation={onOpenDelegation}
        />
      ),
    [
      sessionKey,
      onOpenConversation,
      onOpenDelegation,
      queueEditorRef,
      onTransferQueued,
      readOnly,
      view,
      match,
    ],
  );
  const range = history.range;
  const { turnIds, showingHistory, hasPending, hasQueue } = conversationTranscriptWindow(
    conversation,
    range,
  );
  const rows = useMemo(
    () => [
      ...(turnIds ?? []),
      ...(hasPending ? [pendingRow] : []),
      ...(hasQueue ? [queueRow] : []),
    ],
    [turnIds, hasPending, hasQueue],
  );
  const items = conversationTurnNavigation(conversation, turnIds ?? [], t);
  const navigation = useMemo(
    () => (activeId: string | undefined, locate: (id: string, focus: boolean) => void) => (
      <ConversationTurnNavigator items={items} activeId={activeId} onLocate={locate} />
    ),
    [items],
  );
  const historyActions = conversationHistoryActions(
    conversation,
    history,
    showingHistory,
    loadOlder,
  );

  return (
    <div className="flex h-full min-h-0 flex-col [&_*::highlight(baton-conversation-find)]:bg-warning [&_*::highlight(baton-conversation-find)]:text-warning-foreground">
      {conversation?.capabilities.navigation && onTurnDirectoryOpenChange && (
        <ConversationTurnDirectory
          sessionKey={sessionKey}
          open={turnDirectoryOpen}
          onOpenChange={onTurnDirectoryOpenChange}
          onLocate={history.locate}
        />
      )}
      <div className="baton-conversation-column w-full max-w-(--baton-conversation-width) px-3 @xl:px-5 empty:hidden has-[>[data-slot]]:pt-2.5">
        <ConversationHistoryToolbar
          showOrigin={showOrigin}
          sessionKey={sessionKey}
          onOpenConversation={onOpenConversation}
          {...historyActions}
        />
      </div>
      <div className="relative min-h-0 flex-1">
        {turnIds && turnIds.length > 0 && (
          <ConversationFind
            key={sessionKey}
            sessionKey={sessionKey}
            turnIds={turnIds}
            onOpen={detach}
            onLocate={locate}
          />
        )}
        <ConversationViewport
          key={sessionKey}
          ref={viewport}
          label={t('conversationMessagesRegion')}
          itemIds={rows}
          bottomItemId={hasQueue ? queueRow : undefined}
          virtualized={rows.length > 40}
          renderItem={renderTurn}
          initialPosition={view.position}
          onPositionChange={savePosition}
          onJumpToLatest={showingHistory && range?.hasLater ? history.latest : undefined}
          renderNavigation={items.length > 1 ? navigation : undefined}
          empty={
            conversation?.sync.status === 'live' && (
              <ConversationStreamState
                state="empty"
                title={t('noMessagesYet')}
                description={readOnly ? undefined : t('sendPromptToStart')}
              />
            )
          }
        />
      </div>
    </div>
  );
});
