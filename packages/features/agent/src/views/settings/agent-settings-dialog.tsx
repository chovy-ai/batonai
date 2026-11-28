import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { SettingsDialog, TruncatedText } from '@batonai/ui/components';
import { BookOpen, FileCode, Layers, Lock, SlidersHorizontal, Terminal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { type AgentEditValues, IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentMemoryPane } from '../memory/agent-memory-pane';
import { AgentAvatar } from '../shared/agent-avatar';
import { AgentExecution } from '../shared/agent-execution';
import { AgentLifecycle } from '../shared/agent-lifecycle';
import { AgentProfile } from '../shared/agent-profile';
import { AgentSettingsArguments } from './agent-settings-arguments';
import { AgentSettingsEnvironment } from './agent-settings-environment';
import { AgentSettingsMcp } from './agent-settings-mcp';
import { AgentSettingsSaveStatus } from './agent-settings-save-status';
import { AgentSettingsSkills } from './agent-settings-skills';
import type { AgentSettingsSection } from './use-agent-settings';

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
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const field = editField(section);
  const [localDirty, setLocalDirty] = useState(false);
  const environmentCount = Object.keys(agent?.customEnv ?? {}).length;
  const argumentCount = agent?.customArgs.length ?? 0;
  const memoryCount = service.memory(agentId)?.entries.length ?? 0;
  const skillCount = agent?.skills.length ?? 0;
  const mcpCount = Object.keys(agent?.mcpConfig?.mcpServers ?? {}).length;
  const groups = useMemo(
    () => [
      {
        id: 'settings',
        label: t('settingsGroupSettings'),
        sections: [
          { id: 'general', label: t('settingsTabGeneral'), icon: <SlidersHorizontal /> },
          {
            id: 'environment',
            label: t('settingsTabEnvironment'),
            icon: <Lock />,
            count: environmentCount,
          },
          {
            id: 'arguments',
            label: t('settingsTabArguments'),
            icon: <FileCode />,
            count: argumentCount,
          },
          { id: 'memory', label: t('settingsTabMemory'), icon: <Layers />, count: memoryCount },
        ],
      },
      {
        id: 'abilities',
        label: t('settingsGroupCapabilities'),
        sections: [
          { id: 'skills', label: t('settingsTabSkills'), icon: <BookOpen />, count: skillCount },
          { id: 'mcp', label: t('settingsTabMcp'), icon: <Terminal />, count: mcpCount },
        ],
      },
    ],
    [t, environmentCount, argumentCount, memoryCount, skillCount, mcpCount],
  );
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
      navigationHeader={
        <div className="flex min-w-0 items-center gap-2.5">
          <AgentAvatar agentId={agentId} size="navigation" />
          <div className="grid min-w-0">
            <span className="text-task-body leading-4.5 font-semibold">
              <TruncatedText text={agent?.name ?? t('agent')} />
            </span>
            <span className="text-task-chip leading-4 text-muted-foreground">
              {t('agentSettings')}
            </span>
          </div>
        </div>
      }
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
        <div className="grid gap-5">
          <AgentProfile agentId={agentId} onStartersDirtyChange={setLocalDirty} />
          <AgentExecution agentId={agentId} />
          <AgentLifecycle agentId={agentId} />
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
