import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { WorkspaceCommandPalette } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService } from '../shell.interface';

export const CommandPaletteHost = observer(function CommandPaletteHost() {
  const shell = useService(IShellService);
  const t = useTranslator(desktopMessages);

  const handleOpenChange = usePersistCallback((open: boolean) => {
    shell.setCommandPaletteOpen(open);
  });

  return (
    <WorkspaceCommandPalette
      open={shell.model.commandPaletteOpen}
      onOpenChange={handleOpenChange}
      placeholder={t('commandPlaceholder')}
      emptyTitle={t('commandEmptyTitle')}
      emptyDescription={t('commandEmptyDescription')}
    />
  );
});
