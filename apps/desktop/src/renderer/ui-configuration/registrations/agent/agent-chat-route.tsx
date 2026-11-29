import { useService } from '@batonai/bedrock/di/react';
import { AgentChatPage, AgentNewChatPage } from '@batonai/feature-agent/views';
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
  if (!agentId) {
    return null;
  }
  return sessionId ? (
    <AgentChatPage agentId={agentId} sessionId={sessionId} tabScope={tabScope} onBack={back} />
  ) : (
    <AgentNewChatPage agentId={agentId} onBack={back} onOpen={open} />
  );
});
