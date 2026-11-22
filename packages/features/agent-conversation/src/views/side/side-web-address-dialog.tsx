import { usePersistCallback } from '@batonai/ui';
import { Button, Dialog, Input } from '@batonai/ui/components';
import { type FormEvent, memo, useId, useState } from 'react';

interface Props {
  readonly onOpen: (address: string) => boolean;
  readonly onClose: () => void;
}

export const SideWebAddressDialog = memo(function SideWebAddressDialog({ onOpen, onClose }: Props) {
  const form = useId();
  const [error, setError] = useState<string>();
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const address = String(new FormData(event.currentTarget).get('address') ?? '').trim();
    if (!onOpen(address)) {
      setError('请输入完整的 HTTP 或 HTTPS 地址');
    }
  });
  const change = usePersistCallback((open: boolean) => {
    if (!open) {
      onClose();
    }
  });
  return (
    <Dialog
      open
      onOpenChange={change}
      title="打开网页"
      footer={
        <Button type="submit" form={form}>
          打开
        </Button>
      }
    >
      <form id={form} onSubmit={submit} className="grid gap-2">
        <Input
          name="address"
          aria-label="网页地址"
          aria-invalid={Boolean(error)}
          placeholder="https://example.com"
          required
        />
        {error && (
          <p role="alert" className="text-caption text-destructive">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
});
