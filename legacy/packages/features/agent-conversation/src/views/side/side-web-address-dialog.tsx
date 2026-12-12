import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Dialog, Input } from '@batonai/ui/components';
import { type FormEvent, memo, useId, useState } from 'react';
import { conversationMessages } from '../i18n';

interface Props {
  readonly onOpen: (address: string) => boolean;
  readonly onClose: () => void;
}

export const SideWebAddressDialog = memo(function SideWebAddressDialog({ onOpen, onClose }: Props) {
  const t = useTranslator(conversationMessages);
  const form = useId();
  const [error, setError] = useState<string>();
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const address = String(new FormData(event.currentTarget).get('address') ?? '').trim();
    if (!onOpen(address)) {
      setError(t('webUrlInvalidHint'));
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
      title={t('openWebDialogTitle')}
      footer={
        <Button type="submit" form={form}>
          {t('open')}
        </Button>
      }
    >
      <form id={form} onSubmit={submit} className="grid gap-2">
        <Input
          name="address"
          aria-label={t('webUrlAria')}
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
