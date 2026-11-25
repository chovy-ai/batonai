import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Command, Dialog } from '@batonai/ui/components';
import { BookOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';

interface AgentAddSkillsDialogProps {
  agentId: string;
  onClose: () => void;
}

export const AgentAddSkillsDialog = observer(function AgentAddSkillsDialog({
  agentId,
  onClose,
}: AgentAddSkillsDialogProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const catalog = service.skills.catalog;
  const assigned = service.agent(agentId)?.skills;
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [saving, setSaving] = useState(false);
  const options = useMemo(() => {
    const assignedIds = new Set(assigned?.map(({ skillId }) => skillId));
    return catalog
      .filter(({ skill }) => !assignedIds.has(skill.skillId))
      .map(({ skill }) => ({
        value: skill.skillId,
        label: skill.name,
        description: skill.description,
        icon: <BookOpen size={14} />,
      }));
  }, [catalog, assigned]);
  const select = usePersistCallback((value: string) =>
    setSelected((previous) =>
      previous.includes(value) ? previous.filter((id) => id !== value) : [...previous, value],
    ),
  );
  const close = usePersistCallback((open: boolean) => {
    if (!open && !saving) {
      onClose();
    }
  });
  const save = usePersistCallback(() => {
    setSaving(true);
    void service
      .addSkills(agentId, selected)
      .then(onClose)
      .catch(reportedFailure)
      .finally(() => setSaving(false));
  });
  const refresh = usePersistCallback(() => void service.refreshList('skills'));

  return (
    <Dialog
      title={t('addSkills')}
      open
      onOpenChange={close}
      busy={saving}
      backdrop="blur"
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose} disabled={saving}>
            {t('cancel')}
          </Button>
          <Button size="sm" onClick={save} disabled={saving || !selected.length}>
            {saving ? t('adding') : t('add')}
          </Button>
        </>
      }
    >
      <div className="min-h-26 overflow-hidden rounded-md border border-border">
        <Command
          label={t('addFromSkillLibrary')}
          options={options}
          onSelect={select}
          selectedValues={selected}
          autoFocus
          loading={service.skills.status === 'loading'}
          placeholder={t('searchSkillsEllipsis')}
          emptyText={t('noAvailableSkills')}
        />
      </div>
      {service.skills.error && (
        <div role="alert" className="mt-2 text-caption text-destructive">
          {service.skills.error.message}
          <Button variant="link" size="xs" onClick={refresh}>
            {t('retry')}
          </Button>
        </div>
      )}
    </Dialog>
  );
});
