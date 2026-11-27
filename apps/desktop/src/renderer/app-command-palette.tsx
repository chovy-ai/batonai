import { useService } from '@batonai/bedrock/di/react';
import { IAgentService } from '@batonai/feature-agent';
import { IAgentConversationService } from '@batonai/feature-agent-conversation';
import {
  type Locale,
  type ThemeAccent,
  type ThemeMode,
  useI18n,
  usePersistCallback,
  useTheme,
  useTranslator,
} from '@batonai/ui';
import { Button, CommandDialog, type CommandOption } from '@batonai/ui/components';
import { BookOpen, MessageSquare, PanelLeftClose, PanelLeftOpen, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { buildAppearanceCommandOptions } from './appearance-command-options';
import { compactFolder } from './command-location';
import { desktopMessages, resolveDesktopPageTitle } from './desktop-i18n';
import { skillRoutes } from './ui-configuration/registrations/agent/agent-routes';
import { conversationRoutes } from './ui-configuration/registrations/agent-conversation/conversation-routes';
import { IUiConfigurationService } from './ui-configuration/ui-configuration.interface';

const newConversationShortcut = ['Mod', 'N'] as const;
const toggleSidebarShortcut = ['Mod', 'B'] as const;
const emptyOptions: readonly CommandOption[] = [];
const initialConversationLimit = 2;
const conversationLimitStep = 10;

interface AppCommandPaletteProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCloseAutoFocus: (event: Event) => void;
  readonly sidebarOpen: boolean;
  readonly onToggleSidebar: () => void;
  readonly onNewConversation: () => void;
}

export const AppCommandPalette = observer(function AppCommandPalette({
  open,
  onOpenChange,
  onCloseAutoFocus,
  sidebarOpen,
  onToggleSidebar,
  onNewConversation,
}: AppCommandPaletteProps) {
  const t = useTranslator(desktopMessages);
  const { locale, locales, setLocale } = useI18n();
  const { mode, modes, accent, accents, setMode, setAccent } = useTheme();
  const configuration = useService(IUiConfigurationService);
  const conversations = useService(IAgentConversationService);
  const agents = useService(IAgentService);
  const [limit, setLimit] = useState(initialConversationLimit);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const handleOpenChange = usePersistCallback((next: boolean) => {
    if (!next) {
      setLimit(initialConversationLimit);
      setQuery('');
      setExpanded(false);
    }
    onOpenChange(next);
  });
  const handleLoadMore = usePersistCallback(() => {
    setExpanded(true);
    setLimit((n) => n + conversationLimitStep);
  });
  const handleSelect = usePersistCallback((value: string) => {
    if (value === 'action:new-conversation') {
      onNewConversation();
      return;
    }
    if (value === 'action:toggle-sidebar') {
      onToggleSidebar();
      return;
    }
    if (value.startsWith('locale:')) {
      setLocale(value.slice('locale:'.length) as Locale);
      return;
    }
    if (value.startsWith('theme-mode:')) {
      setMode(value.slice('theme-mode:'.length) as ThemeMode);
      return;
    }
    if (value.startsWith('theme-accent:')) {
      setAccent(value.slice('theme-accent:'.length) as ThemeAccent);
      return;
    }
    if (value.startsWith('conversation:')) {
      const conversationId = value.slice('conversation:'.length);
      configuration.openPage(conversationRoutes.detail, { conversationId });
      return;
    }
    if (value.startsWith('skill:')) {
      const skillId = value.slice('skill:'.length);
      configuration.openPage(skillRoutes.detail, { skillId });
      return;
    }
    if (value.startsWith('page:')) {
      const pageId = value.slice('page:'.length);
      const target = configuration.getPage(pageId);
      const current = configuration.model.tabs.find(
        ({ id }) => id === configuration.model.activeTabId,
      );
      if (target?.navigation?.keepChildRoute && current?.ownerPageId === pageId) {
        return;
      }
      configuration.navigatePage(pageId);
    }
  });
  let options: readonly CommandOption[] = emptyOptions;
  let hasMoreResults = false;
  if (open) {
    const projectMap = new Map(
      conversations.list.projects.map((project) => [project.id, project.title]),
    );
    const activeSummaries = [...conversations.list.summaries.values()]
      .filter((summary) => !summary.archived)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const visibleSummaries = query.trim() ? activeSummaries : activeSummaries.slice(0, limit);
    hasMoreResults = activeSummaries.length > limit;
    const recentConversationOptions: CommandOption[] = visibleSummaries.map((summary) => {
      const projectTitle = summary.projectId ? projectMap.get(summary.projectId) : undefined;
      const location = projectTitle ?? (summary.cwd ? compactFolder(summary.cwd) : undefined);
      return {
        value: `conversation:${summary.conversationId}`,
        label: summary.title.trim() || t('untitledConversation'),
        shortcut: location,
        icon: <MessageSquare />,
        group: t('commandGroupRecent'),
        keywords: [summary.cwd, projectTitle].filter((item): item is string => Boolean(item)),
      };
    });
    const quickActionOptions: CommandOption[] = [
      {
        value: 'action:new-conversation',
        label: t('commandNewConversation'),
        icon: <Plus />,
        shortcut: newConversationShortcut,
        group: t('commandGroupActions'),
      },
      {
        value: 'action:toggle-sidebar',
        label: t('commandToggleSidebar'),
        icon: sidebarOpen ? <PanelLeftClose /> : <PanelLeftOpen />,
        shortcut: toggleSidebarShortcut,
        group: t('commandGroupActions'),
      },
    ];
    const navigationOptions: CommandOption[] = configuration.model.navigation.map(
      ({ id, title, icon: Icon }) => ({
        value: `page:${id}`,
        label: resolveDesktopPageTitle(id, title),
        icon: <Icon />,
        group: t('commandGroupNavigation'),
      }),
    );
    const skillOptions: CommandOption[] = agents.skills.catalog.map(({ skill }) => ({
      value: `skill:${skill.skillId}`,
      label: skill.name,
      description: skill.description || undefined,
      icon: <BookOpen />,
      group: t('commandGroupSkills'),
    }));
    const additionalOptions = [
      ...navigationOptions,
      ...skillOptions,
      ...buildAppearanceCommandOptions({ locale, locales, mode, modes, accent, accents }),
    ];
    hasMoreResults ||= !expanded && additionalOptions.length > 0;
    options = [
      ...recentConversationOptions,
      ...quickActionOptions,
      ...(query.trim() || expanded ? additionalOptions : []),
    ];
  }
  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      options={options}
      onSelect={handleSelect}
      placeholder={t('commandPlaceholder')}
      density="compact"
      searchValue={query}
      onSearchChange={setQuery}
      shouldFilter
      shortcutVariant="plain"
      footer={
        hasMoreResults ? (
          <Button size="inline" variant="link" onClick={handleLoadMore}>
            {t('loadMoreResults')}
          </Button>
        ) : undefined
      }
    />
  );
});
