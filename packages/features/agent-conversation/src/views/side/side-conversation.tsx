import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import {
  Alert,
  Button,
  ConversationLayout,
  ConversationSideStream,
  Empty,
  Spinner,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useRef } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { ConversationDock } from '../detail/conversation-dock';
import { conversationMessages } from '../i18n';
import { ConversationTranscript } from '../transcript/conversation-transcript';

interface SideConversationProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly onBack: () => void;
}

export const SideConversation = observer(function SideConversation({
  conversationId,
  tabScope,
  onBack,
}: SideConversationProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const editor = useRef<ComposerEditorHandle>(null);
  const retry = usePersistCallback(() => service.retry(conversationId));
  return (
    <ConversationSideStream
      label={t('sideConversationRegion')}
      title={t('sideTabSideWithTitle', { title: conversationTitle(summary?.title) })}
      meta={t('sideTab')}
      backLabel={t('backToSideList')}
      quote={summary?.side?.quote}
      onBack={onBack}
    >
      {service.isMissing(conversationId) && (
        <Empty title={t('sideConversationNotFound')} density="compact" />
      )}
      {conversation?.sync.status === 'loading' && (
        <Spinner aria-label={t('loadingSideConversation')} />
      )}
      {conversation?.sync.status === 'error' && (
        <Alert
          variant="destructive"
          title={t('loadSideFailed')}
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              {t('retry')}
            </Button>
          }
          announce
        >
          {conversation.sync.error.message}
        </Alert>
      )}
      {conversation &&
        (conversation.sync.status === 'live' || conversation.sync.status === 'catching_up') && (
          <div className="h-144 max-h-dvh min-h-64 min-w-0 [&_[data-slot=conversation-turn-block]]:gap-1 [&_[data-slot=conversation-message][data-variant=bubble]>div:first-child]:px-3.5 [&_[data-slot=conversation-message][data-variant=bubble]>div:first-child]:py-1.5 [&_[data-slot=conversation-message][data-variant=bubble]>div:first-child]:leading-5 [&_[data-slot=conversation-message]_p]:leading-5 [&_[data-slot=conversation-message][data-variant=bubble]>div:first-child]:text-stream-title [&_[data-slot=conversation-markdown]]:text-body [&_[data-slot=conversation-markdown]]:leading-5 [&_[data-slot=conversation-viewport-list]>li:first-child]:pt-0">
            <ConversationLayout
              transcript={
                <ConversationTranscript
                  conversationId={conversationId}
                  tabScope={tabScope}
                  showOrigin={false}
                />
              }
              composer={
                <ConversationDock
                  conversationId={conversationId}
                  editorRef={editor}
                  readOnly={summary?.archived}
                />
              }
            />
          </div>
        )}
    </ConversationSideStream>
  );
});
