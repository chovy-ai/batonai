import { useTranslator } from '@batonai/ui';
import type {
  ConversationSidebarGroupProps,
  ConversationSidebarRowLabels,
  ConversationSidebarShellLabels,
  FolderStatusDot,
} from '@batonai/ui/components';
import { useMemo } from 'react';
import { conversationListMessages } from './conversation-list-i18n';

type FolderMenuLabels = NonNullable<ConversationSidebarGroupProps['folderMenuLabels']>;

export function useConversationSidebarLabels() {
  const t = useTranslator(conversationListMessages);

  const shellLabels = useMemo<ConversationSidebarShellLabels>(
    () => ({
      newConversation: t('newConversation'),
      addProject: t('addProject'),
      searchPlaceholder: t('searchPlaceholder'),
      clearSearch: t('clearSearch'),
      recentSearches: t('recentSearches'),
      clearSearchHistory: t('clearSearchHistory'),
      filterProjects: t('filterProjects'),
      allProjects: t('allProjects'),
      searchProjectsPlaceholder: t('searchProjectsPlaceholder'),
      noProjectsFound: t('noProjectsFound'),
      pinProject: t('pinProject'),
      unpinProject: t('unpinProject'),
      multiSelectHint: t('multiSelectHint'),
      dropFolderLabel: t('dropFolderLabel'),
      draftEmptyLabel: t('newDraft'),
      draftDiscardLabel: t('discardDraft'),
      searchEmptyLabel: t('searchEmpty'),
      searchUntitledLabel: t('untitled'),
      searchArchivedLabel: t('archivedBadge'),
    }),
    [t],
  );

  const rowLabels = useMemo<ConversationSidebarRowLabels>(
    () => ({
      actions: t('actions'),
      pin: t('pin'),
      unpin: t('unpin'),
      rename: t('rename'),
      archive: t('archive'),
      restore: t('restore'),
      filterProject: t('filterThisProject'),
      copyGroup: t('copyGroup'),
      copyPath: t('copyPath'),
      openInEditor: t('openInEditor'),
      copyId: t('copyId'),
      fork: t('fork'),
      remove: t('remove'),
      untitled: t('untitled'),
      statusRunning: t('statusRunning'),
      statusWaiting: t('statusWaiting'),
      statusInput: t('statusInput'),
      statusError: t('statusError'),
      statusUnread: t('statusUnread'),
    }),
    [t],
  );

  const folderMenuLabels = useMemo<FolderMenuLabels>(
    () => ({
      newInProject: t('newInProject'),
      filterProject: t('filterThisProject'),
      pinProject: t('pinProject'),
      unpinProject: t('unpinProject'),
      openInEditor: t('openInEditor'),
      hideProject: t('hideProject'),
    }),
    [t],
  );

  const folderStatusLabels = useMemo<Readonly<Record<FolderStatusDot, string>>>(
    () => ({
      waiting: t('folderStatusWaiting'),
      failed: t('folderStatusFailed'),
      unread: t('folderStatusUnread'),
      running: t('folderStatusRunning'),
    }),
    [t],
  );

  return { t, shellLabels, rowLabels, folderMenuLabels, folderStatusLabels };
}
