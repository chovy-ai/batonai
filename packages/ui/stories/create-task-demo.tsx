import { Alert, Button, Dialog, Field, Input, Spinner } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { type FormEvent, type ReactElement, useId, useState } from 'react';

export const waitForDemoRequest = () =>
  new Promise<void>((resolve) => window.setTimeout(resolve, 650));

export function CreateTask({
  fail = false,
  onCreated,
  trigger,
}: {
  fail?: boolean;
  trigger?: ReactElement;
  onCreated: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);
  const id = useId();
  const updateOpen = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setName('');
      setError('');
      setInvalid(false);
    }
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const task = name.trim();
    if (!task) {
      setInvalid(true);
      event.currentTarget.querySelector('input')?.focus();
      return;
    }
    setBusy(true);
    setInvalid(false);
    setError('');
    await waitForDemoRequest();
    setBusy(false);
    if (fail) {
      setError('本地服务暂时不可用。恢复连接后重试。');
    } else {
      onCreated(task);
      updateOpen(false);
    }
  };

  return (
    <Dialog
      title="创建任务"
      trigger={
        trigger ?? (
          <Button>
            <Plus aria-hidden="true" />
            创建任务
          </Button>
        )
      }
      open={open}
      onOpenChange={updateOpen}
      busy={busy}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={() => updateOpen(false)}>
            取消
          </Button>
          <Button type="submit" form={id} disabled={busy} aria-busy={busy}>
            {busy && <Spinner size="sm" />}
            {busy ? '创建中…' : '创建任务'}
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={submit} className="grid gap-3 pb-3">
        <Field label="任务名称" error={invalid ? '请输入任务名称' : undefined}>
          {(control) => (
            <Input
              {...control}
              value={name}
              readOnly={busy}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          )}
        </Field>
        {error && (
          <Alert title="无法创建任务" variant="destructive" announce>
            {error}
          </Alert>
        )}
      </form>
    </Dialog>
  );
}
