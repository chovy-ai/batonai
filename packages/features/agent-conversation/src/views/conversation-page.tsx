import { usePersistCallback } from '@batonai/ui';
import { Button, ConversationSplitLayout, EmptyState } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { conversationViewState } from './conversation-view-state';
import { ConversationDetail } from './detail/conversation-detail';
import { NewConversationPanel } from './detail/new-conversation-panel';
import { ConversationList } from './list/conversation-list';

interface ConversationPageProps {
  readonly tabScope: object;
  readonly conversationId?: string;
  readonly draftKey?: string;
  readonly landing?: boolean;
  readonly onOpenConversation: (id: string) => void;
  readonly onOpenInTab: (id: string) => void;
  readonly onNewConversation: (directory?: string) => void;
  readonly onOpenList: () => void;
  readonly onDiscardDraft: () => void;
}

export const ConversationPage = observer(function ConversationPage({
  tabScope,
  conversationId,
  draftKey,
  landing,
  onOpenConversation,
  onOpenInTab,
  onNewConversation,
  onOpenList,
  onDiscardDraft,
}: ConversationPageProps) {
  const preferences = conversationViewState(tabScope);
  const [showLandingList, setShowLandingList] = useState(false);
  const resize = usePersistCallback((width: number) => {
    preferences.listWidth = width;
  });
  const showList = usePersistCallback(() => {
    setShowLandingList(true);
    if (!landing) {
      onOpenList();
    }
  });
  const start = usePersistCallback(() => onNewConversation());
  const detail = conversationId ? (
    <ConversationDetail
      key={conversationId}
      tabScope={tabScope}
      conversationId={conversationId}
      onOpenList={showList}
      onOpenConversation={onOpenConversation}
    />
  ) : draftKey ? (
    <NewConversationPanel
      key={draftKey}
      draftKey={draftKey}
      onOpenList={showList}
      onDiscard={onDiscardDraft}
    />
  ) : (
    <EmptyState title="选择一条对话" action={<Button onClick={start}>新建对话</Button>} />
  );
  return (
    <ConversationSplitLayout
      showDetail={Boolean(conversationId || (draftKey && (!landing || !showLandingList)))}
      defaultListWidth={preferences.listWidth}
      onListWidthChange={resize}
      list={
        <ConversationList
          tabScope={tabScope}
          selectedId={conversationId}
          onOpen={onOpenConversation}
          onOpenInTab={onOpenInTab}
          onNewConversation={onNewConversation}
        />
      }
      detail={detail}
    />
  );
});
