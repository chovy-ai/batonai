import { useService } from '@batonai/bedrock/di/react';
import { PropertyList, PropertyRow, RelativeTime } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';

export const SkillPropertyPanel = observer(function SkillPropertyPanel({
  skillId,
}: {
  skillId: string;
}) {
  const skill = useService(IAgentService).skill(skillId)?.skill;
  if (!skill) {
    return null;
  }
  return (
    <div className="grid gap-3 p-2.5">
      <PropertyList density="compact" title="属性">
        <PropertyRow density="compact" label="名称" value={<code>{skill.name}</code>} />
        <PropertyRow density="compact" label="描述" value={skill.description} />
        <PropertyRow density="compact" label="文件数" value={`${skill.files.length + 1} 个文件`} />
        <PropertyRow
          density="compact"
          label="更新时间"
          value={<RelativeTime value={skill.updatedAt} />}
        />
        <PropertyRow
          density="compact"
          label="创建时间"
          value={<RelativeTime value={skill.createdAt} />}
        />
      </PropertyList>
      <p className="border-t border-border px-2 pt-3 text-caption text-muted-foreground">
        改动将在智能体下次启动时生效。
      </p>
    </div>
  );
});
