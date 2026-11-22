import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { AlertDialog, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';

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
      toast.success('已删除技能');
      onClose();
      onDeleted?.();
    } catch {
      setError(
        service.skill(skillId)?.error?.message ?? service.skills.error?.message ?? '无法删除技能',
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
      title="删除技能"
      description={
        record
          ? `删除「${name}」后，会从 ${count} 个智能体上取下此技能。此操作无法撤销。`
          : '需要先读取使用此技能的智能体。'
      }
      confirmLabel={canConfirm ? '删除技能' : '重试'}
      pendingLabel={busy ? '删除中…' : '加载中…'}
      error={error}
    />
  );
});
