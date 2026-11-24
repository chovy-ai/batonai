import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { SettingsDialog } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { type AgentEditValues, IAgentService } from '../../agent/agent.interface';
import { AgentMemoryPane } from '../memory/agent-memory-pane';
import { AgentExecution } from '../shared/agent-execution';
import { AgentProfile } from '../shared/agent-profile';
import { AgentSettingsArguments } from './agent-settings-arguments';
import { AgentSettingsEnvironment } from './agent-settings-environment';
import { AgentSettingsMcp } from './agent-settings-mcp';
import { AgentSettingsSaveStatus } from './agent-settings-save-status';
import { AgentSettingsSkills } from './agent-settings-skills';
import type { AgentSettingsSection } from './use-agent-settings';

const groups = [
  {
    id: 'settings',
    label: '设置',
    sections: [
      { id: 'general', label: '通用' },
      { id: 'environment', label: '环境变量' },
      { id: 'arguments', label: '自定义参数' },
      { id: 'memory', label: '记忆' },
    ],
  },
  {
    id: 'abilities',
    label: '能力',
    sections: [
      { id: 'skills', label: '技能' },
      { id: 'mcp', label: 'MCP' },
    ],
  },
] as const;
const editFields = { environment: 'customEnv', arguments: 'customArgs', mcp: 'mcpServer' } as const;

function editField(section: AgentSettingsSection): keyof AgentEditValues | undefined {
  return section === 'environment' || section === 'arguments' || section === 'mcp'
    ? editFields[section]
    : undefined;
}

interface AgentSettingsDialogProps {
  agentId: string;
  section: AgentSettingsSection;
  onSectionChange: (section: AgentSettingsSection | undefined) => void;
  onAddSkills: () => void;
}

export const AgentSettingsDialog = observer(function AgentSettingsDialog({
  agentId,
  section,
  onSectionChange,
  onAddSkills,
}: AgentSettingsDialogProps) {
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const field = editField(section);
  const [localDirty, setLocalDirty] = useState(false);
  const dirty =
    localDirty ||
    (field
      ? service.edit(agentId)?.[field].dirty
      : section === 'memory' && service.memory(agentId)?.dirty);
  const change = usePersistCallback((target: string) => {
    setLocalDirty(false);
    onSectionChange(target as AgentSettingsSection);
  });
  const close = usePersistCallback((open: boolean) => {
    if (!open) {
      onSectionChange(undefined);
    }
  });
  const discard = usePersistCallback(() => {
    setLocalDirty(false);
    if (field) {
      service.discardEditDraft(agentId, field);
    }
    if (section === 'memory') {
      service.discardMemoryDocument(agentId);
    }
  });

  return (
    <SettingsDialog
      open
      onOpenChange={close}
      description={agent?.name}
      groups={groups}
      section={section}
      onSectionChange={change}
      dirty={Boolean(dirty)}
      onDiscard={discard}
      contentWidth={section === 'memory' ? 'split' : section === 'general' ? 'full' : 'standard'}
      sectionStatus={
        section === 'general' && <AgentSettingsSaveStatus key={agentId} agentId={agentId} />
      }
    >
      {section === 'general' && (
        <div className="grid gap-6">
          <AgentProfile agentId={agentId} onStartersDirtyChange={setLocalDirty} />
          <AgentExecution agentId={agentId} />
        </div>
      )}
      {section === 'environment' && (
        <AgentSettingsEnvironment agentId={agentId} onDirtyChange={setLocalDirty} />
      )}
      {section === 'arguments' && (
        <AgentSettingsArguments agentId={agentId} onDirtyChange={setLocalDirty} />
      )}
      {section === 'memory' && <AgentMemoryPane agentId={agentId} />}
      {section === 'skills' && <AgentSettingsSkills agentId={agentId} onAddSkills={onAddSkills} />}
      {section === 'mcp' && <AgentSettingsMcp agentId={agentId} />}
    </SettingsDialog>
  );
});
