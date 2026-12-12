import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTheme, useTranslator } from '@batonai/ui';
import {
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  WorkspaceConnectionBadge,
} from '@batonai/ui/components';
import { Command, Moon, Sun } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService } from '../shell.interface';

export const SidebarUtilityFooter = observer(function SidebarUtilityFooter() {
  const shell = useService(IShellService);
  const t = useTranslator(desktopMessages);
  const theme = useTheme();

  const handleOpenCommandPalette = usePersistCallback(() => shell.setCommandPaletteOpen(true));
  const handleToggleTheme = usePersistCallback(() => {
    theme.setMode(theme.resolvedTheme === 'dark' ? 'light' : 'dark');
  });

  const daemonLabel =
    shell.model.daemonStatus === 'disconnected' ? t('daemonDisconnected') : t('daemonConnecting');

  return (
    <SidebarFooter className="px-2 py-1.5">
      {shell.model.daemonStatus !== 'connected' ? (
        <WorkspaceConnectionBadge status={shell.model.daemonStatus} label={daemonLabel} />
      ) : null}
      <SidebarMenu className="flex-row items-center gap-0.5">
        <SidebarMenuItem className="shrink-0">
          <SidebarMenuButton
            size="icon"
            aria-label={t('openCommandPalette')}
            onClick={handleOpenCommandPalette}
          >
            <Command className="size-4" />
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem className="shrink-0">
          <SidebarMenuButton size="icon" aria-label={t('toggleTheme')} onClick={handleToggleTheme}>
            {theme.resolvedTheme === 'dark' ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  );
});
