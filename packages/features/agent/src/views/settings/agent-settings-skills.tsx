import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, SettingsRow, SettingsSection, Spinner } from '@batonai/ui/components';
import { Plus, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { providers, reportedFailure } from '../shared/agent-presentation';
import { AgentSkillSwitch } from './agent-skill-switch';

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
  const setRuntime = usePersistCallback((name: string, active: boolean) =>
    service.setRuntimeSkillEnabled(agentId, name, active).catch(reportedFailure),
  );
  const setAssigned = usePersistCallback((id: string, active: boolean) =>
    service.setSkillEnabled(agentId, id, active).catch(reportedFailure),
  );
  const retry = usePersistCallback(() => void service.refreshList('skills'));

  return (
    <div className="grid gap-7">
      <SettingsSection
        title={t('assignedSkillsTitle')}
        headingSize="compact"
        description={t('assignedSkillsDescription')}
        action={
          !archived && (
            <Button variant="outline" size="sm" onClick={onAddSkills}>
              <Plus />
              {t('addSkills')}
            </Button>
          )
        }
      >
        {agent?.skills.length ? (
          agent.skills.map(({ skillId, enabled }) => {
            const skill = service.skills.skills.get(skillId)?.skill;
            const name = skill?.name ?? skillId;
            return (
              <SettingsRow key={skillId} label={name} description={skill?.description}>
                {archived ? (
                  <Badge variant="secondary">
                    {enabled ? t('skillEnabled') : t('skillPaused')}
                  </Badge>
                ) : (
                  <AgentSkillSwitch
                    id={skillId}
                    label={name}
                    enabled={enabled}
                    onToggle={setAssigned}
                  />
                )}
              </SettingsRow>
            );
          })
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
        headingSize="compact"
        description={
          provider
            ? t('inheritedSkillsDescription', { provider: providers[provider].label })
            : undefined
        }
        action={
          <Button
            variant="outline"
            size="sm"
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
        {runtime?.skills.map(({ name, description, path }) => {
          const enabled = !agent?.disabledRuntimeSkills.includes(name);
          return (
            <SettingsRow key={path} label={name} description={description}>
              {archived ? (
                <Badge variant="secondary">
                  {enabled ? t('skillEnabled') : t('skillDisabled')}
                </Badge>
              ) : (
                <AgentSkillSwitch id={name} label={name} enabled={enabled} onToggle={setRuntime} />
              )}
            </SettingsRow>
          );
        })}
      </SettingsSection>
    </div>
  );
});
