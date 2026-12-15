import type { IConversationListService } from '@batonai/feature-conversation';
import type { PullRequestListPreferences } from '@batonai/feature-pull-request';
import { buildPullRequestsRouteUrl } from '@batonai/feature-pull-request/views';
import type { ISettingsService } from '@batonai/feature-settings';
import { formatShortcut, type useTheme } from '@batonai/ui';
import type { WorkspaceCommandPaletteProps } from '@batonai/ui/components';
import {
  Archive,
  ArchiveRestore,
  ExternalLink,
  FolderPlus,
  GitFork,
  GitPullRequestArrow,
  Paintbrush,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  Settings,
  SquareMenu,
  SquarePen,
} from '@batonai/ui/icons';
import type { NavigateFunction } from 'react-router';
import type { desktopMessages } from '../../desktop-i18n';
import type { IShellService } from '../contract/shell.interface';
import { buildThemePaletteItems } from './command-palette-theme-items';

export type PaletteGroup = NonNullable<WorkspaceCommandPaletteProps['groups']>[number];
export type PaletteItem = PaletteGroup['items'][number];

export interface BuildCommandPaletteGroupsInput {
  readonly list: IConversationListService;
  readonly pullRequestPrefs?: PullRequestListPreferences;
  readonly shell: IShellService;
  readonly settings: ISettingsService;
  readonly theme: ReturnType<typeof useTheme>;
  readonly navigate: NavigateFunction;
  readonly activeConversationId?: string;
  readonly t: typeof desktopMessages.t;
}

export function buildActionItems(
  input: BuildCommandPaletteGroupsInput,
  newInProjects: PaletteItem[],
): PaletteItem[] {
  const { list, shell, settings, theme, navigate, t } = input;
  const themeItems = buildThemePaletteItems(theme, t);
  return [
    {
      id: 'action:settings',
      kind: 'action',
      title: t('commandOpenSettings'),
      searchTerms: ['settings', 'preferences', 'theme', 'appearance', 'shortcuts', '设置', '偏好'],
      shortcut: formatShortcut(['Mod', ',']),
      icon: <Settings className="size-4" />,
      onSelect: () => settings.open(),
    },
    {
      id: 'action:new',
      kind: 'action',
      title: t('commandNewConversation'),
      searchTerms: ['new', 'draft'],
      shortcut: formatShortcut(['Mod', 'n']),
      icon: <SquarePen className="size-4" />,
      onSelect: () => void navigate(`/draft/${list.createDraft().draftId}`),
    },
    ...(newInProjects.length > 0
      ? [
          {
            id: 'action:new-in',
            kind: 'submenu' as const,
            title: t('commandNewInProject'),
            searchTerms: ['new', 'project'],
            icon: <SquarePen className="size-4" />,
            submenuTitle: t('commandNewInProject'),
            submenuGroups: [
              { id: 'projects', label: t('commandGroupProjects'), items: newInProjects },
            ],
          },
        ]
      : []),
    {
      id: 'action:add-project',
      kind: 'action',
      title: t('commandAddProject'),
      searchTerms: ['add', 'folder', 'project'],
      icon: <FolderPlus className="size-4" />,
      onSelect: () => void list.addProject(),
    },
    {
      id: 'action:pull-requests',
      kind: 'action',
      title: t('commandOpenPullRequests'),
      searchTerms: ['pr', 'prs', 'pull', 'requests', 'github', 'review', 'merge', 'branch'],
      icon: <GitPullRequestArrow className="size-4" />,
      onSelect: () => void navigate(buildPullRequestsRouteUrl(input.pullRequestPrefs)),
    },
    {
      id: 'action:sidebar',
      kind: 'action',
      title: t('toggleSidebar'),
      searchTerms: ['sidebar', 'toggle'],
      shortcut: formatShortcut(['Mod', 'b']),
      icon: <PanelLeft className="size-4" />,
      onSelect: () => shell.toggleSidebar(),
    },
    {
      id: 'action:right-panel',
      kind: 'action',
      title: t('toggleRightPanel'),
      searchTerms: ['panel', 'right', 'diff'],
      shortcut: formatShortcut(['Mod', 'Alt', 'b']),
      icon: <PanelRight className="size-4" />,
      onSelect: () =>
        shell.model.rightPanelOpen ? shell.closeRightPanel() : shell.openRightPanel(),
    },
    {
      id: 'action:details',
      kind: 'action',
      title: t('toggleDetailsPanel'),
      searchTerms: ['details', 'inspector'],
      shortcut: formatShortcut(['Mod', 'i']),
      icon: <SquareMenu className="size-4" />,
      onSelect: () => shell.toggleDetailsPanel(),
    },
    {
      id: 'action:theme',
      kind: 'submenu',
      title: t('commandChangeTheme'),
      searchTerms: ['theme', 'dark', 'light', 'system'],
      icon: <Paintbrush className="size-4" />,
      submenuTitle: t('commandChangeTheme'),
      submenuGroups: [{ id: 'theme-options', label: t('commandChangeTheme'), items: themeItems }],
    },
  ];
}

export function buildCurrentItems(input: BuildCommandPaletteGroupsInput): PaletteItem[] {
  const { list, navigate, activeConversationId, t } = input;
  const activeConv = activeConversationId
    ? list.model.conversations.find((item) => item.conversationId === activeConversationId)
    : undefined;
  if (!activeConv) {
    return [];
  }
  return [
    {
      id: 'current:pin',
      kind: 'action',
      title: activeConv.pinned ? t('commandUnpinConversation') : t('commandPinConversation'),
      icon: activeConv.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />,
      onSelect: () => void list.pin(activeConv.conversationId, !activeConv.pinned),
    },
    {
      id: 'current:archive',
      kind: 'action',
      title: activeConv.archived
        ? t('commandRestoreConversation')
        : t('commandArchiveConversation'),
      icon: activeConv.archived ? (
        <ArchiveRestore className="size-4" />
      ) : (
        <Archive className="size-4" />
      ),
      onSelect: () =>
        void (activeConv.archived
          ? list.restore(activeConv.conversationId)
          : list.archive(activeConv.conversationId)),
    },
    {
      id: 'current:fork',
      kind: 'action',
      title: t('commandForkConversation'),
      icon: <GitFork className="size-4" />,
      onSelect: () =>
        void list
          .fork(activeConv.conversationId)
          .then((f) => void navigate(`/c/${f.conversationId}`)),
    },
    ...(activeConv.cwd
      ? [
          {
            id: 'current:editor',
            kind: 'action' as const,
            title: t('commandOpenInEditor'),
            description: activeConv.cwd,
            icon: <ExternalLink className="size-4" />,
            onSelect: () => void list.openProjectInEditor(activeConv.cwd),
          },
        ]
      : []),
  ];
}
