import { useService } from '@batonai/bedrock/di/react';
import { IAgentService, type McpServer } from '../../agent/agent.interface';

export const emptyServer: McpServer = { command: '', args: [], env: {}, url: '' };

export function useAgentMcpDraft(agentId: string, originalName?: string) {
  const service = useService(IAgentService);
  const draft = service.edit(agentId)?.mcpServer.value;
  const existing = originalName
    ? service.agent(agentId)?.mcpConfig?.mcpServers[originalName]
    : undefined;
  return {
    name: draft?.name ?? originalName ?? '',
    server: draft?.server ?? existing ?? emptyServer,
  };
}
