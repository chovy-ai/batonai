import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationSceneTransition, ConversationSplitLayout } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { AgentChatDetail } from './agent-chat-detail';
import { AgentChatList } from './agent-chat-list';

export const AgentChatPage = observer(function AgentChatPage({
  agentId,
  sessionId,
  tabScope,
  onBack,
  onNew,
  onOpen,
  onCreated,
}: {
  readonly agentId: string;
  readonly sessionId?: string;
  readonly tabScope: object;
  readonly onBack: () => void;
  readonly onNew: () => void;
  readonly onOpen: (id: string) => void;
  readonly onCreated: (id: string) => boolean;
}) {
  const service = useService(IAgentService);
  const scope = sessionId ?? 'draft';
  const [listFor, setListFor] = useState<string>();
  const [listOpen, setListOpen] = useState(true);
  const [createdId, setCreatedId] = useState<string>();
  const resumeDraft = usePersistCallback(() => {
    if (sessionId) {
      newChat();
    } else {
      setListFor(undefined);
    }
  });
  const showList = usePersistCallback(() => setListFor(scope));
  const toggleList = usePersistCallback(() => setListOpen((open) => !open));
  const newChat = usePersistCallback(() => {
    service.showArchivedChats(agentId, false);
    setListFor(undefined);
    setCreatedId(undefined);
    onNew();
  });
  const open = usePersistCallback((id: string) => {
    setListFor(undefined);
    setCreatedId(undefined);
    onOpen(id);
  });
  const created = usePersistCallback((id: string) => {
    if (onCreated(id)) {
      service.showArchivedChats(agentId, false);
      setListFor(undefined);
      setCreatedId(id);
    }
  });

  return (
    <ConversationSplitLayout
      listOpen={listOpen}
      showDetail={listFor !== scope}
      list={
        <AgentChatList
          agentId={agentId}
          selectedId={sessionId}
          onBack={onBack}
          onNew={newChat}
          onOpen={open}
          onResumeDraft={resumeDraft}
        />
      }
      detail={
        <ConversationSceneTransition
          scene={sessionId ? 'active' : 'draft'}
          promoteDraft={Boolean(sessionId && sessionId === createdId)}
        >
          <AgentChatDetail
            agentId={agentId}
            sessionId={sessionId}
            tabScope={tabScope}
            listOpen={listOpen}
            onBack={onBack}
            onShowList={showList}
            onToggleList={toggleList}
            onCreated={created}
          />
        </ConversationSceneTransition>
      }
    />
  );
});
