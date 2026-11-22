import { useService } from '@batonai/bedrock/di/react';
import { Button } from '@batonai/ui/components';
import { BookOpenText, Plus, Settings } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';

interface AgentSkillsSectionProps {
  agentId: string;
  onManage: () => void;
  onAdd: () => void;
}

export const AgentSkillsSection = observer(function AgentSkillsSection({
  agentId,
  onManage,
  onAdd,
}: AgentSkillsSectionProps) {
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const assigned = agent?.skills;
  return (
    <section className="grid gap-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-body font-medium">
          技能<span className="text-caption text-muted-foreground">{assigned?.length ?? 0}</span>
        </h2>
        {!agent?.archivedAt && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" onClick={onManage}>
              <Settings />
              管理
            </Button>
            <Button variant="ghost" size="xs" onClick={onAdd}>
              <Plus />
              添加
            </Button>
          </div>
        )}
      </header>
      {assigned?.length ? (
        <ul className="flex flex-wrap gap-2">
          {assigned.map(({ skillId, enabled }) => {
            const skill = service.skills.skills.get(skillId)?.skill;
            return (
              <li
                key={skillId}
                className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-label"
              >
                <BookOpenText size={14} className="text-muted-foreground" />
                {skill?.name ?? skillId}
                {!enabled && <span className="text-caption text-muted-foreground">已暂停</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-caption text-muted-foreground">尚未分配技能</p>
      )}
    </section>
  );
});
