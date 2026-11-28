import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Badge, Button } from '@batonai/ui/components';
import { Plus, SlidersHorizontal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentSkillChip } from './agent-skill-chip';

interface AgentSkillsSectionProps {
  agentId: string;
  onManage: () => void;
  onAdd: () => void;
  onOpenSkill: (skillId: string) => void;
}

export const AgentSkillsSection = observer(function AgentSkillsSection({
  agentId,
  onManage,
  onAdd,
  onOpenSkill,
}: AgentSkillsSectionProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const assigned = agent?.skills;
  return (
    <section className="grid gap-1.5">
      <header className="relative -top-px flex items-center justify-between gap-2">
        <h2 className="relative -top-px flex items-center gap-2.5 text-task-body font-semibold">
          {t('skill')}
          <Badge variant="soft" size="count">
            {assigned?.length ?? 0}
          </Badge>
        </h2>
        {!agent?.archivedAt && (
          <div className="relative -top-px flex items-center gap-1">
            <Button variant="subtle" size="section-action" onClick={onManage}>
              <SlidersHorizontal />
              {t('manage')}
            </Button>
            <Button variant="subtle" size="section-action" onClick={onAdd}>
              <Plus />
              {t('add')}
            </Button>
          </div>
        )}
      </header>
      {assigned?.length ? (
        <ul className="flex flex-wrap gap-2">
          {assigned.map(({ skillId }) => (
            <li key={skillId}>
              <AgentSkillChip agentId={agentId} skillId={skillId} onOpenSkill={onOpenSkill} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-caption text-muted-foreground">{t('noSkillsAssignedYet')}</p>
      )}
    </section>
  );
});
