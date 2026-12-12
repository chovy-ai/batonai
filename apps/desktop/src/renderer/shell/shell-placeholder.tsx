import { useTranslator } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { desktopMessages } from '../desktop-i18n';

export const ShellPlaceholder = observer(function ShellPlaceholder() {
  const t = useTranslator(desktopMessages);
  return (
    <main className="flex h-dvh flex-col">
      <div
        aria-hidden="true"
        className="baton-drag-region h-(--baton-workspace-topbar-height) shrink-0"
      />
      <p
        className="flex min-h-0 flex-1 items-center justify-center text-sm text-muted-foreground"
        role="status"
      >
        {t('shellPlaceholder')}
      </p>
    </main>
  );
});
