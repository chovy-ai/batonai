import { useService } from '@batonai/bedrock/di/react';
import { RelativeTime } from '@batonai/ui/components';
import { BookOpenText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { AgentAvatar } from '../shared/agent-avatar';
import type { skillColumnLabels } from './skill-list-design';

interface SkillListCellProps {
  skillId: string;
  column: keyof typeof skillColumnLabels;
}

export const SkillListCell = observer(function SkillListCell({
  skillId,
  column,
}: SkillListCellProps) {
  const row = useService(IAgentService).skills.skills.get(skillId);
  if (!row) {
    return null;
  }
  const { skill, agents } = row;
  switch (column) {
    case 'name':
      return (
        <span className="flex min-w-0 items-center gap-2">
          <BookOpenText size={14} className="shrink-0 text-muted-foreground" />
          <span
            className="shrink-0 truncate font-medium data-[described]:max-w-1/2"
            data-described={skill.description ? '' : undefined}
          >
            {skill.name}
          </span>
          {skill.description && (
            <span className="truncate text-caption text-muted-foreground">{skill.description}</span>
          )}
        </span>
      );
    case 'agents': {
      const first = agents[0];
      return first ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <AgentAvatar agentId={first.agentId} size="xs" />
          <span className="truncate">{first.name}</span>
          {agents.length > 1 && (
            <span className="shrink-0 text-caption text-muted-foreground">
              +{agents.length - 1}
            </span>
          )}
        </span>
      ) : (
        '—'
      );
    }
    case 'updated_at':
      return <RelativeTime value={skill.updatedAt} />;
    case 'created_at':
      return <RelativeTime value={skill.createdAt} />;
  }
});
