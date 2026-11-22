import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Badge, Button, MultiSelect } from '@batonai/ui/components';
import { BookOpenText, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';

interface AgentDraftSkillsProps {
  draftKey: string;
}
const noSkills: readonly string[] = [];

export const AgentDraftSkills = observer(function AgentDraftSkills({
  draftKey,
}: AgentDraftSkillsProps) {
  const service = useService(IAgentService);
  const selected = service.draft(draftKey)?.draft.skillIds ?? noSkills;
  const { skills, catalog, status, error } = service.skills;
  const options = useMemo(
    () =>
      catalog.map(({ skill }) => ({
        value: skill.skillId,
        label: skill.name,
        description: skill.description,
        icon: <BookOpenText size={14} />,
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
      <h3 className="text-label font-medium">技能</h3>
      <MultiSelect
        label="从技能库添加"
        placeholder="从技能库添加"
        searchPlaceholder="搜索技能"
        emptyText={status === 'loading' ? '加载中…' : '没有可选技能'}
        options={options}
        value={selected}
        onValueChange={select}
      />
      {status === 'error' && (
        <div role="alert" className="text-caption text-destructive">
          {error?.message}{' '}
          <Button size="xs" onClick={retry}>
            重试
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
                  aria-label={`移除 ${name}`}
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
