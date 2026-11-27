import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationLayout,
  ConversationSelection,
  DetailLayout,
  EmptyState,
  Skeleton,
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
  const sync = conversation?.sync;
  const retry = usePersistCallback(() => service.retry(conversationId));
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const quote = usePersistCallback((text: string) => {
    service.setQuote(conversationId, text);
    const editor = editorRef.current;
    const end = editor?.textLength ?? 0;
    editor?.focus();
    editor?.setSelectionRange(end, end);
  });
  const missing = service.isMissing(conversationId);
  const canShowComposer =
    conversation &&
    sync?.status !== 'loading' &&
    (sync?.status !== 'error' || conversation.seq > 0);
  const canUseSelection = canShowComposer && !summary?.archived;
  const showSideEntries = capabilities.sideConversationEntries === true;
  const selection = useMemo(
    () =>
      canUseSelection
        ? showSideEntries
          ? { onQuote: quote, onSide: side.quote }
          : { onQuote: quote }
        : undefined,
    [canUseSelection, showSideEntries, side.quote],
  );
  const blockedReason = sync?.status === 'error' ? t('blockedSyncToSend') : undefined;

  return (
    <DetailLayout
      bodyLayout="fill"
      headerPlacement="content"
      inspectorPadding="none"
      defaultInspectorWidth={356}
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
        <EmptyState
          title={t('conversationNotFound')}
          action={<Button onClick={onOpenList}>{t('backToConversationList')}</Button>}
        />
      ) : (
        <>
          {summary?.archived && (
            <Banner variant="neutral" title={t('conversationArchivedBanner')} />
          )}
          {sync?.status === 'error' && (
            <Banner
              variant="destructive"
              title={t('syncFailedTitle')}
              description={sync.error.message}
              action={
                <Button variant="outline" size="xs" onClick={retry}>
                  {t('retry')}
                </Button>
              }
            />
          )}
          {sync?.status === 'catching_up' && (
            <Banner variant="info" title={t('syncingConversation')} loading />
          )}
          {(!sync || sync.status === 'loading') && (
            <div
              role="status"
              aria-label={t('loadingConversation')}
              className="mx-auto w-full max-w-(--baton-reading-width) space-y-3 px-4 py-6"
            >
              <Skeleton shape="row" />
              <Skeleton shape="block" />
            </div>
          )}
          {conversation && sync?.status !== 'loading' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1">
                <ConversationLayout
                  floating={
                    !sideOpen ? (
                      <ConversationFloatingResources
                        conversationId={conversationId}
                        onSelectPlaceholderTab={setPlaceholderTab}
                      />
                    ) : undefined
                  }
                  transcript={
                    <ConversationSelection {...selection}>
                      <ConversationTranscript
                        conversationId={conversationId}
                        tabScope={tabScope}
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
                        onTransferQueued={showSideEntries ? side.transfer : undefined}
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
