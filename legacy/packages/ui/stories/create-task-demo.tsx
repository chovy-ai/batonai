import { Alert, AlertDialog, Button, Dialog, Field, Input, Spinner } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { type FormEvent, type ReactElement, useId, useRef, useState } from 'react';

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
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const id = useId();

  const closeImmediately = () => {
    setConfirmDiscard(false);
    setOpen(false);
    setName('');
    setError('');
    setInvalid(false);
  };

  const updateOpen = (next: boolean) => {
    if (!next && name.trim()) {
      setConfirmDiscard(true);
      return;
    }
    if (next) {
      setOpen(true);
    } else {
      closeImmediately();
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    nameInput.current?.focus();
    const task = name.trim();
    if (!task) {
      setInvalid(true);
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
      closeImmediately();
    }
  };

  return (
    <>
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
          <Field label="任务名称" error={invalid ? '请输入任务名称。' : undefined}>
            {(control) => (
              <Input
                {...control}
                ref={nameInput}
                placeholder="例如，检查构建结果"
                value={name}
                readOnly={busy}
                onChange={(event) => {
                  setName(event.currentTarget.value);
                  if (invalid && event.currentTarget.value.trim()) {
                    setInvalid(false);
                  }
                }}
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
      <AlertDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="放弃未保存的输入"
        description="当前已填写的任务名称尚未保存，放弃后输入内容会被清空。"
        confirmLabel="放弃输入"
        cancelLabel="继续编辑"
        variant="destructive"
        onConfirm={closeImmediately}
      />
    </>
  );
}
