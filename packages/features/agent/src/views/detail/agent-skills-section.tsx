import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { BookOpen, Plus, Settings } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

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
  const open = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const skillId = event.currentTarget.dataset.skillId;
    if (skillId) {
      onOpenSkill(skillId);
    }
  });
  return (
    <section className="grid gap-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-body font-medium">
          {t('skill')}
          <span className="text-caption text-muted-foreground">{assigned?.length ?? 0}</span>
        </h2>
        {!agent?.archivedAt && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" onClick={onManage}>
              <Settings />
              {t('manage')}
            </Button>
            <Button variant="ghost" size="xs" onClick={onAdd}>
              <Plus />
              {t('add')}
            </Button>
          </div>
        )}
      </header>
      {assigned?.length ? (
        <ul className="flex flex-wrap gap-2">
          {assigned.map(({ skillId, enabled }) => {
            const skill = service.skills.skills.get(skillId)?.skill;
            return (
              <li key={skillId}>
                <Button size="sm" variant="outline" data-skill-id={skillId} onClick={open}>
                  <BookOpen className="text-muted-foreground" />
                  {skill?.name ?? skillId}
                  {!enabled && (
                    <span className="text-caption text-muted-foreground">{t('skillPaused')}</span>
                  )}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-caption text-muted-foreground">{t('noSkillsAssignedYet')}</p>
      )}
    </section>
  );
});
