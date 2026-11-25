import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, MultiSelect } from '@batonai/ui/components';
import { BookOpen, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

interface AgentDraftSkillsProps {
  draftKey: string;
}
const noSkills: readonly string[] = [];

export const AgentDraftSkills = observer(function AgentDraftSkills({
  draftKey,
}: AgentDraftSkillsProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const selected = service.draft(draftKey)?.draft.skillIds ?? noSkills;
  const { skills, catalog, status, error } = service.skills;
  const options = useMemo(
    () =>
      catalog.map(({ skill }) => ({
        value: skill.skillId,
        label: skill.name,
        description: skill.description,
        icon: <BookOpen size={14} />,
      })),
    [catalog],
  );
  const select = usePersistCallback((skillIds: readonly string[]) =>
    service.updateDraft(draftKey, { skillIds }),
  );
  const remove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    select(selected.filter((skillId) => skillId !== event.currentTarget.dataset.skill));
  });
  const retry = usePersistCallback(() => void service.refreshList('skills'));

  return (
    <div className="grid gap-2 p-4">
      <h3 className="text-label font-medium">{t('skill')}</h3>
      <MultiSelect
        label={t('addFromSkillLibrary')}
        placeholder={t('addFromSkillLibrary')}
        searchPlaceholder={t('searchSkills')}
        emptyText={status === 'loading' ? t('loading') : t('noAvailableSkills')}
        options={options}
        value={selected}
        onValueChange={select}
      />
      {status === 'error' && (
        <div role="alert" className="text-caption text-destructive">
          {error?.message}{' '}
          <Button size="xs" onClick={retry}>
            {t('retry')}
          </Button>
        </div>
      )}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((skillId) => {
            const name = skills.get(skillId)?.skill.name ?? skillId;
            return (
              <Badge key={skillId} variant="secondary">
                {name}
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('removeItemAria', { name })}
                  data-skill={skillId}
                  onClick={remove}
                >
                  <X />
                </Button>
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
});
