import { useService } from '@batonai/bedrock/di/react';
import { IConversationService } from '@batonai/feature-conversation';
import { IPullRequestService } from '@batonai/feature-pull-request';
import { ISettingsService } from '@batonai/feature-settings';
import { usePersistCallback, useTheme, useTranslator } from '@batonai/ui';
import { WorkspaceCommandPalette } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { useMatch, useNavigate } from 'react-router';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService } from '../contract/shell.interface';
import { buildCommandPaletteGroups } from './command-palette-groups';

export const CommandPaletteHost = observer(function CommandPaletteHost() {
  const shell = useService(IShellService);
  const list = useService(IConversationService).list;
  const pullRequest = useService(IPullRequestService);
  const settings = useService(ISettingsService);
  const t = useTranslator(desktopMessages);
  const theme = useTheme();
  const navigate = useNavigate();
  const activeConversationId = useMatch('/c/:conversationId')?.params.conversationId;

  const handleOpenChange = usePersistCallback((open: boolean) => shell.setCommandPaletteOpen(open));

  const labels = useMemo(
    () => ({
      placeholder: t('commandPlaceholder'),
      commandModePlaceholder: t('commandModePlaceholder'),
      clear: t('commandClearQuery'),
      emptyTitle: t('commandEmptyTitle'),
      emptyDescription: t('commandEmptyDescription'),
      commandModeEmptyTitle: t('commandModeEmptyTitle'),
      commandModeEmptyDescription: t('commandModeEmptyDescription'),
      back: t('commandFooterBack'),
      navigate: t('commandFooterNavigate'),
      select: t('commandFooterSelect'),
      close: t('commandFooterClose'),
      commandModeHint: t('commandModeHint'),
    }),
    [t],
  );

  const { groups, searchGroups } = useMemo(
    () =>
      buildCommandPaletteGroups({
        list,
        pullRequestPrefs: pullRequest.model.list.preferences,
        shell,
        settings,
        theme,
        navigate,
        activeConversationId,
        t,
      }),
    [
      activeConversationId,
      list,
      list.model.conversations,
      list.model.projects,
      list.model.visibleProjects,
      navigate,
      pullRequest.model.list.preferences,
      settings,
      shell,
      t,
      theme,
    ],
  );

  return (
    <WorkspaceCommandPalette
      open={shell.model.commandPaletteOpen}
      onOpenChange={handleOpenChange}
      groups={groups}
      searchGroups={searchGroups}
      labels={labels}
    />
  );
});
