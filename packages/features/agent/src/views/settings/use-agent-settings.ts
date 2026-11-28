import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';

export type AgentSettingsSection =
  | 'general'
  | 'environment'
  | 'arguments'
  | 'memory'
  | 'skills'
  | 'mcp';

export function useAgentSettings(agentId: string, initialSection?: AgentSettingsSection) {
  const service = useService(IAgentService);
  const [section, setSection] = useState<AgentSettingsSection | undefined>(initialSection);
  const changeSection = usePersistCallback((next: AgentSettingsSection | undefined) => {
    setSection(next);
    const agent = service.agent(agentId);
    if (next === 'general' && agent && agent.provider !== 'scripted') {
      void service.loadProviderModels(agent.provider);
    }
    if (next === 'mcp' && agent) {
      void service.refreshRuntimeMcp(agent.provider);
    }
    if (next === 'memory') {
      void service.refreshMemory(agentId);
    }
    if (next === 'skills' && agent) {
      void service.refreshRuntimeSkills(agent.provider);
      if (service.skills.status !== 'ready') {
        void service.refreshList('skills');
      }
    }
  });
  return { section, changeSection };
}
