import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { RemovableChip } from '@batonai/ui/components';
import { BookOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';

export const AgentSkillChip = observer(function AgentSkillChip({
  agentId,
  skillId,
  onOpenSkill,
}: {
  agentId: string;
  skillId: string;
  onOpenSkill: (id: string) => void;
}) {
  const service = useService(IAgentService);
  const t = useTranslator(agentMessages);
  const agent = service.agent(agentId);
  const assigned = agent?.skills.find((item) => item.skillId === skillId);
  const name = service.skills.skills.get(skillId)?.skill.name ?? skillId;
  const open = usePersistCallback(() => onOpenSkill(skillId));
  const remove = usePersistCallback(() => {
    if (agent && !agent.archivedAt) {
      void service
        .setSkills(
          agentId,
          agent.skills.filter((item) => item.skillId !== skillId).map((item) => item.skillId),
        )
        .catch(reportedFailure);
    }
  });
  return (
    <RemovableChip
      label={name}
      icon={<BookOpen />}
      muted={!assigned?.enabled}
      suffix={!assigned?.enabled ? t('skillPaused') : undefined}
      onOpen={open}
      onRemove={agent?.archivedAt ? undefined : remove}
      removeLabel={t('removeNamedSkill', { name })}
    />
  );
});
