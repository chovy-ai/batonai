import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

interface DeleteSkillDialogProps {
  skillId: string;
  onClose: () => void;
  onDeleted?: () => void;
}

export const DeleteSkillDialog = observer(function DeleteSkillDialog({
  skillId,
  onClose,
  onDeleted,
}: DeleteSkillDialogProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const record = service.skills.skills.get(skillId);
  const name = record?.skill.name ?? service.skill(skillId)?.skill?.name ?? skillId;
  const count = record?.agents.length ?? 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const close = usePersistCallback((open: boolean) => {
    if (!open) {
      onClose();
    }
  });
  const confirm = usePersistCallback(async () => {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await service.deleteSkill(skillId);
      toast.success(t('skillDeletedToast'));
      onClose();
      onDeleted?.();
    } catch {
      setError(
        service.skill(skillId)?.error?.message ??
          service.skills.error?.message ??
          t('deleteSkillFailed'),
      );
    } finally {
      setBusy(false);
    }
  });
  const canConfirm = Boolean(record) && service.skills.status !== 'loading';
  const retry = usePersistCallback(() => void service.refreshList('skills'));

  return (
    <AlertDialog
      open
      onOpenChange={close}
      onConfirm={canConfirm ? confirm : retry}
      busy={busy || service.skills.status === 'loading'}
      variant={canConfirm ? 'destructive' : 'default'}
      title={t('deleteSkillTitle')}
      description={
        record
          ? count === 0
            ? t('deleteSkillDescriptionUnused', { name })
            : t(count === 1 ? 'deleteSkillDescriptionSingular' : 'deleteSkillDescription', {
                name,
                count,
              })
          : t('deleteSkillNeedLoad')
      }
      confirmLabel={canConfirm ? t('deleteSkill') : t('retry')}
      pendingLabel={busy ? t('deleting') : t('loading')}
      error={error}
    />
  );
});
