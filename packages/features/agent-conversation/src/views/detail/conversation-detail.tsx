import { useService } from '@batonai/bedrock/di/react';
import { useConversationQuoteSource } from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import {
  ConversationLayout,
  ConversationSelection,
  ConversationStreamState,
  DetailLayout,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { conversationMessages } from '../i18n';
import { ConversationFloatingResources } from '../side/conversation-floating-resources';
import { ConversationSidePanel } from '../side/conversation-side-panel';
import type { SidePlaceholderTab } from '../side/conversation-side-tab-utils';
import { useConversationSide } from '../side/use-conversation-side';
import { ConversationTranscript } from '../transcript/conversation-transcript';
import { ConversationDetailHeader } from './conversation-detail-header';
import { ConversationDetailStatus } from './conversation-detail-status';
import { ConversationDock } from './conversation-dock';

interface ConversationDetailProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly onOpenList: () => void;
  readonly onOpenConversation: (id: string) => void;
}
export const ConversationDetail = observer(function ConversationDetail({
  conversationId,
  tabScope,
  onOpenList,
  onOpenConversation,
}: ConversationDetailProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const capabilities = useConversationCapabilities();
  const conversation = service.conversation(conversationId);
  const session = service.session(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const sideLayout = service.sideLayout(conversationId);
  const sideOpen = sideLayout.open;
  const changeSide = usePersistCallback((open: boolean) =>
    service.setSideOpen(conversationId, open),
  );
  const side = useConversationSide(conversationId);
  const toggleSide = usePersistCallback(() => changeSide(!sideOpen));
  const [turnDirectoryOpen, setTurnDirectoryOpen] = useState(false);
  const openTurnDirectory = usePersistCallback(() => setTurnDirectoryOpen(true));
  const [placeholderTab, setPlaceholderTab] = useState<SidePlaceholderTab>(null);
  const openChanges = usePersistCallback(() => {
    setPlaceholderTab(null);
    service.activateSideTab(conversationId, { key: 'changes', kind: 'changes' });
    changeSide(true);
  });
  const sync = session?.sync;
  const editorRef = useRef<ComposerEditorHandle>(null);
  const quote = usePersistCallback((text: string) => {
    service.setQuote(conversationId, text);
    editorRef.current?.focus({ preventScroll: true });
  });
  const getQuoteDraft = usePersistCallback(() => service.composer(conversationId));
  const quoteSource = useConversationQuoteSource(
    `conversation:${conversationId}`,
    quote,
    getQuoteDraft,
  );
  const missing = service.isMissing(conversationId);
  const canShowComposer =
    conversation &&
    sync?.status !== 'loading' &&
    (sync?.status !== 'error' || (session?.seq ?? 0) > 0);
  const canUseSelection = canShowComposer && !summary?.archived;
  const showSideEntries = capabilities.sideConversationEntries === true;
  const selection = useMemo(
    () =>
      canUseSelection
        ? { onQuote: quoteSource.capture, onSide: showSideEntries ? side.quote : undefined }
        : undefined,
    [canUseSelection, quoteSource.capture, showSideEntries, side.quote],
  );
  const blockedReason = sync?.status === 'error' ? t('blockedSyncToSend') : undefined;
  return (
    <DetailLayout
      bodyLayout="fill"
      headerPlacement="content"
      inspectorPadding="none"
      inspectorDivider="inline"
      inspectorSurface="canvas"
      inspectorTitle={t('conversationResources')}
      inspectorOpen={sideOpen}
      inspectorExpanded={sideLayout.expanded}
      onInspectorOpenChange={changeSide}
      inspector={
        <ConversationSidePanel
          conversationId={conversationId}
          tabScope={tabScope}
          side={side}
          placeholderTab={placeholderTab}
          onPlaceholderTabChange={setPlaceholderTab}
        />
      }
      header={
        <ConversationDetailHeader
          density="page"
          conversationId={conversationId}
          sideOpen={sideOpen}
          onToggleSide={toggleSide}
          onOpenChanges={openChanges}
          onOpenList={onOpenList}
          onOpenConversation={onOpenConversation}
          onOpenTurnDirectory={openTurnDirectory}
        />
      }
    >
      {missing ? (
        <ConversationStreamState
          state="missing"
          title={t('conversationNotFound')}
          description={t('conversationMayBeDeleted')}
          actionLabel={t('backToConversationList')}
          onAction={onOpenList}
        />
      ) : (
        <>
          <ConversationDetailStatus conversationId={conversationId} />
          {conversation && sync?.status !== 'loading' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1">
                <ConversationLayout
                  floating={
                    <ConversationFloatingResources
                      conversationId={conversationId}
                      onSelectPlaceholderTab={setPlaceholderTab}
                    />
                  }
                  transcript={
                    <ConversationSelection
                      key={conversationId}
                      transcriptRef={quoteSource.transcriptRef}
                      {...selection}
                    >
                      <ConversationTranscript
                        conversationId={conversationId}
                        tabScope={tabScope}
                        editorRef={editorRef}
                        onTransferQueued={showSideEntries ? side.transfer : undefined}
                        onOpenConversation={onOpenConversation}
                        turnDirectoryOpen={turnDirectoryOpen}
                        onTurnDirectoryOpenChange={setTurnDirectoryOpen}
                      />
                    </ConversationSelection>
                  }
                  composer={
                    canShowComposer && (
                      <ConversationDock
                        conversationId={conversationId}
                        editorRef={editorRef}
                        readOnly={summary?.archived}
                        blockedReason={blockedReason}
                        onJumpToQuote={quoteSource.jump}
                      />
                    )
                  }
                />
              </div>
            </div>
          )}
        </>
      )}
    </DetailLayout>
  );
});
