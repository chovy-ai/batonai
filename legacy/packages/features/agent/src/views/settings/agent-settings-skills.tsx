import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, SettingsSection, Spinner } from '@batonai/ui/components';
import { Plus, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { providers } from '../shared/agent-presentation';
import { AgentAssignedSkill } from './agent-assigned-skill';
import { AgentInheritedSkill } from './agent-inherited-skill';

interface AgentSettingsSkillsProps {
  agentId: string;
  onAddSkills: () => void;
}

export const AgentSettingsSkills = observer(function AgentSettingsSkills({
  agentId,
  onAddSkills,
}: AgentSettingsSkillsProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const provider = agent?.provider;
  const runtime = provider && service.runtimeSkills(provider);
  const archived = Boolean(agent?.archivedAt);
  const refresh = usePersistCallback(() => {
    if (provider) {
      void service.refreshRuntimeSkills(provider);
    }
  });
  const retry = usePersistCallback(() => void service.refreshList('skills'));

  return (
    <div className="grid gap-7">
      <SettingsSection
        title={t('assignedSkillsTitle')}
        description={t('assignedSkillsDescription')}
        action={
          !archived && (
            <Button variant="raised" size="settings-action" onClick={onAddSkills}>
              <Plus />
              {t('addSkills')}
            </Button>
          )
        }
      >
        {agent?.skills.length ? (
          agent.skills.map(({ skillId }) => (
            <AgentAssignedSkill key={skillId} agentId={agentId} skillId={skillId} />
          ))
        ) : (
          <p className="p-4 text-caption text-muted-foreground">{t('noSkillsAssignedYet')}</p>
        )}
        {service.skills.error && (
          <div className="p-4 text-caption text-destructive" role="alert">
            {service.skills.error.message}
            <Button size="xs" variant="link" onClick={retry}>
              {t('retry')}
            </Button>
          </div>
        )}
      </SettingsSection>
      <SettingsSection
        title={t('inheritedSkillsTitle')}
        description={
          provider
            ? t('inheritedSkillsDescription', { provider: providers[provider].label })
            : undefined
        }
        action={
          <Button
            variant="raised"
            size="settings-action-compact"
            onClick={refresh}
            disabled={runtime?.status === 'loading'}
          >
            <RefreshCw />
            {t('refresh')}
          </Button>
        }
      >
        {runtime?.status === 'loading' && (
          <div className="p-4" role="status">
            <Spinner size="sm" />
            <span className="sr-only">{t('loading')}</span>
          </div>
        )}
        {runtime?.error && (
          <p className="p-4 text-caption text-destructive" role="alert">
            {runtime.error.message}
          </p>
        )}
        {runtime?.status === 'ready' && !runtime.skills.length && (
          <p className="p-4 text-caption text-muted-foreground">{t('noInheritedSkills')}</p>
        )}
        {runtime?.skills.map(({ path }) => (
          <AgentInheritedSkill key={path} agentId={agentId} path={path} />
        ))}
      </SettingsSection>
    </div>
  );
});
