import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Badge, Button, SettingsRow, SettingsSection, Spinner } from '@batonai/ui/components';
import { Plus, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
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
        title="分配给智能体"
        headingSize="compact"
        description="关闭后暂停使用，仍保留分配。"
        action={
          !archived && (
            <Button variant="outline" size="sm" onClick={onAddSkills}>
              <Plus />
              添加技能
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
                  <Badge variant="secondary">{enabled ? '已启用' : '已暂停'}</Badge>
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
          <p className="p-4 text-caption text-muted-foreground">尚未分配技能</p>
        )}
        {service.skills.error && (
          <div className="p-4 text-caption text-destructive" role="alert">
            {service.skills.error.message}
            <Button size="xs" variant="link" onClick={retry}>
              重试
            </Button>
          </div>
        )}
      </SettingsSection>
      <SettingsSection
        title="从 Provider 继承"
        headingSize="compact"
        description={
          provider
            ? `来自本机的 ${providers[provider].label}。关闭的技能不会出现在智能体中。`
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
            刷新
          </Button>
        }
      >
        {runtime?.status === 'loading' && (
          <div className="p-4" role="status">
            <Spinner size="sm" />
            <span className="sr-only">加载中…</span>
          </div>
        )}
        {runtime?.error && (
          <p className="p-4 text-caption text-destructive" role="alert">
            {runtime.error.message}
          </p>
        )}
        {runtime?.status === 'ready' && !runtime.skills.length && (
          <p className="p-4 text-caption text-muted-foreground">没有可继承的技能</p>
        )}
        {runtime?.skills.map(({ name, description, path }) => {
          const enabled = !agent?.disabledRuntimeSkills.includes(name);
          return (
            <SettingsRow key={path} label={name} description={description}>
              {archived ? (
                <Badge variant="secondary">{enabled ? '已启用' : '已关闭'}</Badge>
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
