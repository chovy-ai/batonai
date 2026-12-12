import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { SemanticIcon, Switch, TruncatedText } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { providers, reportedFailure } from '../shared/agent-presentation';

export const AgentInheritedSkill = observer(function AgentInheritedSkill({
  agentId,
  path,
}: {
  agentId: string;
  path: string;
}) {
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const provider = agent?.provider ?? 'scripted';
  const skill = service.runtimeSkills(provider).skills.find((item) => item.path === path);
  const enabled = !agent?.disabledRuntimeSkills.includes(skill?.name ?? '');
  const [pending, setPending] = useState(false);
  const toggle = usePersistCallback((next: boolean) => {
    if (!skill) {
      return;
    }
    setPending(true);
    void service
      .setRuntimeSkillEnabled(agentId, skill.name, next)
      .catch(reportedFailure)
      .finally(() => setPending(false));
  });
  const Icon = providers[provider].icon;
  return (
    <div className="flex min-h-16.5 items-center gap-4 pl-4 pr-5 py-3">
      <SemanticIcon tone="neutral">
        <Icon />
      </SemanticIcon>
      <div className="grid min-w-0 flex-1 gap-0.5 text-body font-medium">
        <TruncatedText text={skill?.name ?? path} />
        <div className="font-mono text-caption leading-4.5 font-normal text-muted-foreground">
          <TruncatedText text={path} />
        </div>
      </div>
      <Switch
        appearance="tonal"
        aria-label={skill?.name ?? path}
        checked={enabled}
        onCheckedChange={toggle}
        disabled={pending || Boolean(agent?.archivedAt)}
      />
    </div>
  );
});
