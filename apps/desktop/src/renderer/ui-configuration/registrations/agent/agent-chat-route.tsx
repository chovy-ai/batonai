import { useService } from '@batonai/bedrock/di/react';
import { AgentChatPage } from '@batonai/feature-agent/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { IUiConfigurationService, type PageSlotProps } from '../../ui-configuration.interface';
import { agentRoutes } from './agent-routes';
export const AgentChatRoute = observer(function AgentChatRoute({
  params,
  tabScope,
}: PageSlotProps) {
  const ui = useService(IUiConfigurationService),
    { agentId, sessionId } = params;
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
  const openCreated = usePersistCallback((id: string) => {
    const { tabs, activeTabId } = ui.model;
    const active = tabs.find((tab) => tab.id === activeTabId);
    if (
      active?.pageId !== agentRoutes.newChat ||
      active.params.agentId !== agentId ||
      ui.getTabScope(active.id) !== tabScope
    ) {
      return false;
    }
    open(id);
    return true;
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
      onBack={back}
      onNew={start}
      onOpen={open}
      onCreated={openCreated}
    />
  );
});
