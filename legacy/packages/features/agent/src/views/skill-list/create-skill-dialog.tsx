import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, Button, Dialog, Input, Label, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type SubmitEvent, useId, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

interface CreateSkillDialogProps {
  onClose: () => void;
  onCreated: (skillId: string) => void;
}

export const CreateSkillDialog = observer(function CreateSkillDialog({
  onClose,
  onCreated,
}: CreateSkillDialogProps) {
  const t = useTranslator(agentMessages);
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
      onCreated(skillId);
    } catch {
      setError(service.skills.error?.message ?? t('createSkillFailed'));
    } finally {
      setBusy(false);
    }
  });

  return (
    <>
      <Dialog
        open
        onOpenChange={close}
        title={t('createSkill')}
        description={t('createSkillDescription')}
        busy={busy}
        backdrop="blur"
        width="compact"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={cancel} disabled={busy}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form={id}
              size="sm"
              disabled={busy || !name.trim()}
              aria-busy={busy}
            >
              {busy ? t('creating') : t('createSkill')}
            </Button>
          </>
        }
      >
        <form id={id} className="grid gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-name`}>{t('name')}</Label>
            <Input
              id={`${id}-name`}
              aria-describedby={`${id}-name-help`}
              placeholder={t('skillNamePlaceholder')}
              value={name}
              onChange={changeName}
              maxLength={64}
              required
              disabled={busy}
            />
            <p id={`${id}-name-help`} className="text-caption text-muted-foreground">
              {t('skillNameHelp')}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-description`}>{t('description')}</Label>
            <Textarea
              id={`${id}-description`}
              variant="description"
              placeholder={t('skillDescriptionPlaceholder')}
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
        title={t('discardCreateSkillTitle')}
        description={t('discardCreateSkillDescription')}
        confirmLabel={t('discard')}
      />
    </>
  );
});
