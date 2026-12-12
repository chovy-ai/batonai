import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { PropertyList, PropertyRow, RelativeTime } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

export const SkillPropertyPanel = observer(function SkillPropertyPanel({
  skillId,
}: {
  skillId: string;
}) {
  const t = useTranslator(agentMessages);
  const skill = useService(IAgentService).skill(skillId)?.skill;
  if (!skill) {
    return null;
  }
  const fileCount = skill.files.length + 1;
  return (
    <div className="grid gap-3 p-2.5">
      <PropertyList density="compact" title={t('properties')}>
        <PropertyRow density="compact" label={t('name')} value={<code>{skill.name}</code>} />
        <PropertyRow density="compact" label={t('description')} value={skill.description} />
        <PropertyRow
          density="compact"
          label={t('fileCountLabel')}
          value={t(fileCount === 1 ? 'fileCountValueSingular' : 'fileCountValue', {
            count: fileCount,
          })}
        />
        <PropertyRow
          density="compact"
          label={t('updatedAt')}
          value={<RelativeTime value={skill.updatedAt} />}
        />
        <PropertyRow
          density="compact"
          label={t('createdAt')}
          value={<RelativeTime value={skill.createdAt} />}
        />
      </PropertyList>
      <p className="ring-shadow-divider-top px-2 pt-3 text-caption text-muted-foreground">
        {t('skillChangesTakeEffectHint')}
      </p>
    </div>
  );
});
