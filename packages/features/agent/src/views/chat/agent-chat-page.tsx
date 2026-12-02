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
  promoteDraft,
  listOpen: controlledListOpen,
  defaultListWidth,
  onListWidthChange,
  onShowSidebar,
  onBack,
  onOpenAgents,
  onNew,
  onOpen,
  onCreated,
}: {
  readonly agentId: string;
  readonly sessionId?: string;
  readonly tabScope: object;
  readonly promoteDraft?: boolean;
  readonly listOpen?: boolean;
  readonly defaultListWidth?: number;
  readonly onListWidthChange?: (width: number) => void;
  readonly onShowSidebar?: () => void;
  readonly onBack: () => void;
  readonly onOpenAgents: () => void;
  readonly onNew: () => void;
  readonly onOpen: (id: string) => void;
  readonly onCreated: (id: string) => void;
}) {
  const service = useService(IAgentService);
  const scope = sessionId ?? 'draft';
  const [listFor, setListFor] = useState<string>();
  const [localListOpen, setLocalListOpen] = useState(true);
  const listOpen = controlledListOpen ?? localListOpen;
  const resumeDraft = usePersistCallback(() => {
    if (sessionId) {
      newChat();
    } else {
      setListFor(undefined);
    }
  });
  const showList = usePersistCallback(() => setListFor(scope));
  const toggleList = usePersistCallback(() => setLocalListOpen((open) => !open));
  const newChat = usePersistCallback(() => {
    service.showArchivedChats(agentId, false);
    setListFor(undefined);
    onNew();
  });
  const open = usePersistCallback((id: string) => {
    setListFor(undefined);
    onOpen(id);
  });
  const created = usePersistCallback((id: string) => {
    service.showArchivedChats(agentId, false);
    setListFor(undefined);
    onCreated(id);
  });
  const leaveMissing = usePersistCallback(() => {
    setLocalListOpen(true);
    onShowSidebar?.();
    newChat();
    setListFor('draft');
  });

  return (
    <ConversationSplitLayout
      listOpen={listOpen}
      defaultListWidth={defaultListWidth}
      onListWidthChange={onListWidthChange}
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
          promoteDraft={promoteDraft}
        >
          <AgentChatDetail
            agentId={agentId}
            sessionId={sessionId}
            tabScope={tabScope}
            listOpen={listOpen}
            onBack={onBack}
            onOpenAgents={onOpenAgents}
            onLeaveMissing={leaveMissing}
            onShowList={showList}
            onToggleList={controlledListOpen === undefined ? toggleList : undefined}
            onCreated={created}
          />
        </ConversationSceneTransition>
      }
    />
  );
});
