import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationSceneTransition,
  ConversationSplitLayout,
  EmptyState,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import {
  ConversationCapabilitiesContext,
  type ConversationSkillItem,
} from './conversation-capabilities-context';
import { conversationViewState } from './conversation-view-state';
import { ConversationDetail } from './detail/conversation-detail';
import { NewConversationPanel } from './detail/new-conversation-panel';
import { conversationMessages } from './i18n';
import { ConversationList } from './list/conversation-list';

interface ConversationPageProps {
  readonly tabScope: object;
  readonly conversationId?: string;
  readonly draftKey?: string;
  readonly landing?: boolean;
  readonly promoteDraft?: boolean;
  readonly listOpen?: boolean;
  readonly defaultListWidth?: number;
  readonly onListWidthChange?: (width: number) => void;
  readonly projectFilter?: string;
  readonly skills?: readonly ConversationSkillItem[];
  readonly onOpenInEditor?: (path: string) => void;
  readonly sideConversationEntries?: boolean;
  readonly onOpenConversation: (id: string) => void;
  readonly onOpenConversationInTab?: (id: string) => void;
  readonly onNewConversation: (directory?: string) => void;
  readonly onOpenList: () => void;
}

export const ConversationPage = observer(function ConversationPage({
  tabScope,
  conversationId,
  draftKey,
  landing,
  promoteDraft,
  listOpen = true,
  defaultListWidth,
  onListWidthChange,
  projectFilter,
  skills,
  onOpenInEditor,
  sideConversationEntries = false,
  onOpenConversation,
  onOpenConversationInTab,
  onNewConversation,
  onOpenList,
}: ConversationPageProps) {
  const t = useTranslator(conversationMessages);
  const preferences = conversationViewState(tabScope);
  const [showLandingList, setShowLandingList] = useState(false);
  const capabilities = useMemo(
    () => ({ skills, onOpenInEditor, sideConversationEntries }),
    [skills, onOpenInEditor, sideConversationEntries],
  );
  const resize = usePersistCallback((width: number) => {
    preferences.listWidth = width;
    onListWidthChange?.(width);
  });
  const showList = usePersistCallback(() => {
    setShowLandingList(true);
    if (!landing) {
      onOpenList();
    }
  });
  const start = usePersistCallback(() => onNewConversation());
  const resumeDraft = usePersistCallback(() => setShowLandingList(false));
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
      tabScope={tabScope}
      onOpenList={showList}
    />
  ) : (
    <EmptyState
      title={t('selectConversation')}
      action={<Button onClick={start}>{t('newConversation')}</Button>}
    />
  );
  return (
    <ConversationCapabilitiesContext.Provider value={capabilities}>
      <ConversationSplitLayout
        showDetail={Boolean(conversationId || (draftKey && (!landing || !showLandingList)))}
        listOpen={listOpen}
        defaultListWidth={defaultListWidth ?? preferences.listWidth}
        onListWidthChange={resize}
        list={
          <ConversationList
            selectedId={conversationId}
            draftKey={draftKey}
            onResumeDraft={resumeDraft}
            projectFilter={projectFilter}
            onOpen={onOpenConversation}
            onOpenInTab={onOpenConversationInTab}
            onNewConversation={onNewConversation}
          />
        }
        detail={
          <ConversationSceneTransition
            scene={conversationId ? 'active' : draftKey ? 'draft' : 'empty'}
            promoteDraft={promoteDraft}
          >
            {detail}
          </ConversationSceneTransition>
        }
      />
    </ConversationCapabilitiesContext.Provider>
  );
});
