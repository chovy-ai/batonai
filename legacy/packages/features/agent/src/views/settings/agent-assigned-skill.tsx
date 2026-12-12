import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Badge,
  Button,
  SemanticIcon,
  Switch,
  Tooltip,
  TruncatedText,
} from '@batonai/ui/components';
import { BookOpen, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';

export const AgentAssignedSkill = observer(function AgentAssignedSkill({
  agentId,
  skillId,
}: {
  agentId: string;
  skillId: string;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const assignment = agent?.skills.find((skill) => skill.skillId === skillId);
  const skill = service.skills.skills.get(skillId)?.skill;
  const name = skill?.name ?? skillId;
  const enabled = assignment?.enabled ?? false;
  const [pending, setPending] = useState(false);
  const toggle = usePersistCallback((next: boolean) => {
    setPending(true);
    void service
      .setSkillEnabled(agentId, skillId, next)
      .catch(reportedFailure)
      .finally(() => setPending(false));
  });
  const remove = usePersistCallback(() => {
    setPending(true);
    void service
      .setSkills(
        agentId,
        agent?.skills.filter((skill) => skill.skillId !== skillId).map((skill) => skill.skillId) ??
          [],
      )
      .catch(reportedFailure)
      .finally(() => setPending(false));
  });
  return (
    <div className="flex min-h-16.5 items-center gap-4 px-4 py-3">
      <SemanticIcon tone={enabled ? 'accent' : 'neutral'}>
        <BookOpen className={enabled ? undefined : 'text-faint-foreground'} />
      </SemanticIcon>
      <div className="grid min-w-0 flex-1 gap-0.5 text-body font-medium">
        <div
          className={
            enabled
              ? 'flex min-w-0 items-center gap-2'
              : 'flex min-w-0 items-center gap-2 text-muted-foreground'
          }
        >
          <TruncatedText text={name} />
          {!enabled && (
            <Badge size="tag" variant="soft" className="relative -top-px min-w-12.25 shrink-0">
              {t('skillPaused')}
            </Badge>
          )}
        </div>
        <p className="truncate text-caption leading-4.5 font-normal text-muted-foreground">
          {skill?.description}
        </p>
      </div>
      <Switch
        appearance="tonal"
        aria-label={name}
        checked={enabled}
        onCheckedChange={toggle}
        disabled={pending || Boolean(agent?.archivedAt)}
      />
      {!agent?.archivedAt && (
        <Tooltip content={t('removeNamedSkill', { name })}>
          <Button
            variant="subtle"
            size="icon-2xs"
            aria-label={t('removeNamedSkill', { name })}
            onClick={remove}
            disabled={pending}
          >
            <Trash className="size-3.75" />
          </Button>
        </Tooltip>
      )}
    </div>
  );
});
