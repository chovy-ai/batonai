import type { IConversationListService } from '@batonai/feature-conversation-list';
import { formatShortcut, type useTheme } from '@batonai/ui';
import type { WorkspaceCommandPaletteProps } from '@batonai/ui/components';
import {
  Archive,
  ArchiveRestore,
  ExternalLink,
  FolderPlus,
  GitFork,
  Monitor,
  Moon,
  Paintbrush,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  SquareMenu,
  SquarePen,
  Sun,
} from '@batonai/ui/icons';
import type { NavigateFunction } from 'react-router';
import type { desktopMessages } from '../../desktop-i18n';
import type { IShellService } from '../shell.interface';

export type PaletteGroup = NonNullable<WorkspaceCommandPaletteProps['groups']>[number];
export type PaletteItem = PaletteGroup['items'][number];

export interface BuildCommandPaletteGroupsInput {
  readonly list: IConversationListService;
  readonly shell: IShellService;
  readonly theme: ReturnType<typeof useTheme>;
  readonly navigate: NavigateFunction;
  readonly activeConversationId?: string;
  readonly t: typeof desktopMessages.t;
}

export function buildActionItems(
  input: BuildCommandPaletteGroupsInput,
  newInProjects: PaletteItem[],
): PaletteItem[] {
  const { list, shell, theme, navigate, t } = input;
  const themeItems: PaletteItem[] = [
    {
      id: 'theme:system',
      kind: 'action',
      title: t('commandThemeSystem'),
      searchTerms: ['system', 'theme'],
      icon: <Monitor className="size-4" />,
      selected: theme.mode === 'system',
      onSelect: () => theme.setMode('system'),
    },
    {
      id: 'theme:light',
      kind: 'action',
      title: t('commandThemeLight'),
      searchTerms: ['light', 'theme'],
      icon: <Sun className="size-4" />,
      selected: theme.mode === 'light',
      onSelect: () => theme.setMode('light'),
    },
    {
      id: 'theme:dark',
      kind: 'action',
      title: t('commandThemeDark'),
      searchTerms: ['dark', 'theme'],
      icon: <Moon className="size-4" />,
      selected: theme.mode === 'dark',
      onSelect: () => theme.setMode('dark'),
    },
  ];
  return [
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
