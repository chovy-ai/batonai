import { useService } from '@batonai/bedrock/di/react';
import { AgentChatPage } from '@batonai/feature-agent/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { useNavigationType } from 'react-router';
import { IUiConfigurationService, type PageSlotProps } from '../../ui-configuration.interface';
import { useConversationChrome } from '../agent-conversation/conversation-chrome-context';
import { agentRoutes } from './agent-routes';
export const AgentChatRoute = observer(function AgentChatRoute({
  params,
  tabScope,
}: PageSlotProps) {
  const ui = useService(IUiConfigurationService),
    { agentId, sessionId } = params;
  const chrome = useConversationChrome();
  const navigationType = useNavigationType();
  const back = usePersistCallback(() => {
    if (agentId) {
      ui.navigatePage(agentRoutes.detail, { agentId });
    }
  });
  const open = usePersistCallback((id: string) => {
    if (agentId) {
      ui.navigatePage(agentRoutes.chat, { agentId, sessionId: id });
    }
  });
  const start = usePersistCallback(() => {
    if (agentId) {
      ui.navigatePage(agentRoutes.newChat, { agentId });
    }
  });
  const openAgents = usePersistCallback(() => ui.navigatePage(agentRoutes.list));
  const showSidebar = usePersistCallback(() => {
    if (chrome && !chrome.sidebarOpen) {
      chrome.toggleSidebar();
    }
  });
  const openCreated = usePersistCallback((id: string) => {
    const tab = ui.model.tabs.find((entry) => ui.getTabScope(entry.id) === tabScope);
    if (tab?.pageId !== agentRoutes.newChat || tab.params.agentId !== agentId) {
      return;
    }
    ui.replacePage(tab.id, agentRoutes.chat, { agentId, sessionId: id });
  });
  if (!agentId) {
    return null;
  }
  return (
    <AgentChatPage
      key={agentId}
      agentId={agentId}
      sessionId={sessionId}
      tabScope={tabScope}
      promoteDraft={navigationType === 'REPLACE'}
      listOpen={chrome?.sidebarOpen}
      defaultListWidth={chrome?.sidebarWidth}
      onListWidthChange={chrome?.setSidebarWidth}
      onShowSidebar={showSidebar}
      onBack={back}
      onOpenAgents={openAgents}
      onNew={start}
      onOpen={open}
      onCreated={openCreated}
    />
  );
});
