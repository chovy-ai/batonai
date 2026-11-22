import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { AlertDialog, Button, Dialog, Input, Label, Textarea, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type SubmitEvent, useId, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';

interface CreateSkillDialogProps {
  onClose: () => void;
  onCreated: (skillId: string) => void;
}

export const CreateSkillDialog = observer(function CreateSkillDialog({
  onClose,
  onCreated,
}: CreateSkillDialogProps) {
  const service = useService(IAgentService);
  const id = useId();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const changeName = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setName(event.currentTarget.value);
    setError(undefined);
  });
  const changeDescription = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) =>
    setDescription(event.currentTarget.value),
  );
  const close = usePersistCallback((open: boolean) => {
    if (open || busy) {
      return;
    }
    if (name || description) {
      setConfirm(true);
    } else {
      onClose();
    }
  });
  const cancel = usePersistCallback(() => close(false));
  const submit = usePersistCallback(async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !name.trim()) {
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const skillId = await service.createSkill(name.trim(), description);
      toast.success('已创建技能');
      onCreated(skillId);
    } catch {
      setError(service.skills.error?.message ?? '无法创建技能');
    } finally {
      setBusy(false);
    }
  });

  return (
    <>
      <Dialog
        open
        onOpenChange={close}
        title="创建技能"
        description="从空白的 SKILL.md 开始写。"
        busy={busy}
        backdrop="blur"
        width="compact"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={cancel} disabled={busy}>
              取消
            </Button>
            <Button
              type="submit"
              form={id}
              size="sm"
              disabled={busy || !name.trim()}
              aria-busy={busy}
            >
              {busy ? '创建中…' : '创建技能'}
            </Button>
          </>
        }
      >
        <form id={id} className="grid gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-name`}>名称</Label>
            <Input
              id={`${id}-name`}
              aria-describedby={`${id}-name-help`}
              placeholder="例如：review-helper"
              value={name}
              onChange={changeName}
              maxLength={64}
              required
              disabled={busy}
            />
            <p id={`${id}-name-help`} className="text-caption text-muted-foreground">
              小写字母、数字和连字符，最多 64 个字符，不能重名。
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-description`}>描述</Label>
            <Textarea
              id={`${id}-description`}
              variant="description"
              placeholder="用一句话说什么时候应该把这个技能分配给智能体。"
              value={description}
              onChange={changeDescription}
              rows={2}
              disabled={busy}
            />
          </div>
          {error && (
            <p role="alert" className="text-caption text-destructive">
              {error}
            </p>
          )}
        </form>
      </Dialog>
      <AlertDialog
        open={confirm}
        onOpenChange={setConfirm}
        onConfirm={onClose}
        title="放弃创建技能？"
        description="已填写的内容将被丢弃。"
        confirmLabel="放弃"
      />
    </>
  );
});
