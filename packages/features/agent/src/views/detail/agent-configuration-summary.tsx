import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { BookOpen, ChevronRight, FileCode, Layers, Lock, Terminal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import type { AgentSettingsSection } from '../settings/use-agent-settings';
import { memoryBytesLabel } from '../shared/memory-presentation';

const sections = [
  { id: 'skills', key: 'settingsTabSkills', Icon: BookOpen },
  { id: 'mcp', key: 'mcpServices', Icon: Terminal },
  { id: 'memory', key: 'settingsTabMemory', Icon: Layers },
  { id: 'environment', key: 'settingsTabEnvironment', Icon: Lock },
  { id: 'arguments', key: 'settingsTabArguments', Icon: FileCode },
] as const;
export const AgentConfigurationSummary = observer(function AgentConfigurationSummary({
  agentId,
  onSettings,
}: {
  agentId: string;
  onSettings: (section: AgentSettingsSection) => void;
}) {
  const service = useService(IAgentService);
  const t = useTranslator(agentMessages);
  const agent = service.agent(agentId);
  const memory = service.memory(agentId);
  const open = usePersistCallback((event: MouseEvent<HTMLButtonElement>) =>
    onSettings(event.currentTarget.dataset.section as AgentSettingsSection),
  );
  const managed = agent?.mcpConfig?.mcpServers ?? {};
  const inherited = service
    .runtimeMcp(agent?.provider ?? 'scripted')
    .servers.filter((server) => !Object.hasOwn(managed, server.name)).length;
  const summaries = {
    skills: t('enabledSkillCount', {
      enabled: agent?.skills.filter((item) => item.enabled).length ?? 0,
      total: agent?.skills.length ?? 0,
    }),
    mcp: t('combinedMcpCount', { managed: Object.keys(managed).length, inherited }),
    memory: t('memorySummary', {
      count: memory?.entries.length ?? 0,
      size: memoryBytesLabel(memory?.totalBytes ?? 0),
    }),
    environment: t('lockedVariableCount', { count: Object.keys(agent?.customEnv ?? {}).length }),
    arguments: t('argumentCount', { count: agent?.customArgs.length ?? 0 }),
  };
  return (
    <section className="grid gap-2 px-3.5">
      <div className="mx-1.5 mb-1 h-px ring-shadow-top" />
      <h3 className="mb-1 px-1.5 text-caption leading-4 font-semibold text-muted-foreground">
        {t('configurationSummary')}
      </h3>
      <div className="grid gap-1">
        {sections.map(({ id, key, Icon }) => (
          <Button
            key={id}
            data-section={id}
            size="settings-link"
            variant="inspector"
            onClick={open}
          >
            <Icon className="size-3.5 text-muted-foreground" />
            <span>{t(key)}</span>
            <span className="ml-auto truncate text-task-chip font-normal text-muted-foreground">
              {summaries[id]}
            </span>
            <ChevronRight className="-ml-0.5 size-3 text-faint-foreground" />
          </Button>
        ))}
      </div>
    </section>
  );
});
