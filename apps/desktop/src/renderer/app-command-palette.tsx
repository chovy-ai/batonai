import { useService } from '@batonai/bedrock/di/react';
import { IAgentService } from '@batonai/feature-agent';
import { IAgentConversationService } from '@batonai/feature-agent-conversation';
import { usePersistCallback } from '@batonai/ui';
import { Button, CommandDialog, type CommandOption } from '@batonai/ui/components';
import { BookOpen, MessageSquare, PanelLeftClose, PanelLeftOpen, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { skillRoutes } from './ui-configuration/registrations/agent/agent-routes';
import { conversationRoutes } from './ui-configuration/registrations/agent-conversation/conversation-routes';
import { IUiConfigurationService } from './ui-configuration/ui-configuration.interface';

const newConversationShortcut = ['Mod', 'N'] as const;
const toggleSidebarShortcut = ['Mod', 'B'] as const;
const emptyOptions: readonly CommandOption[] = [];
const initialConversationLimit = 6;
const conversationLimitStep = 10;

interface AppCommandPaletteProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCloseAutoFocus: (event: Event) => void;
  readonly sidebarOpen: boolean;
  readonly onToggleSidebar: () => void;
}

function compactFolder(path: string): string {
  const normalized = path.replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  return parts.length >= 2 ? `${parts.at(-2)}/${parts.at(-1)}` : (parts.at(-1) ?? path);
}

export const AppCommandPalette = observer(function AppCommandPalette({
  open,
  onOpenChange,
  onCloseAutoFocus,
  sidebarOpen,
  onToggleSidebar,
}: AppCommandPaletteProps) {
  const configuration = useService(IUiConfigurationService);
  const conversations = useService(IAgentConversationService);
  const agents = useService(IAgentService);
  const [limit, setLimit] = useState(initialConversationLimit);

  const handleOpenChange = usePersistCallback((next: boolean) => {
    if (!next) {
      setLimit(initialConversationLimit);
    }
    onOpenChange(next);
  });

  const handleLoadMore = usePersistCallback(() => {
    setLimit((current) => current + conversationLimitStep);
  });

  const handleSelect = usePersistCallback((value: string) => {
    if (value === 'action:new-conversation') {
      configuration.openNewTab();
      return;
    }
    if (value === 'action:toggle-sidebar') {
      onToggleSidebar();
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
      configuration.openPage(value.slice('page:'.length));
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
    const visibleSummaries = activeSummaries.slice(0, limit);
    hasMoreResults = activeSummaries.length > limit;

    const recentConversationOptions: CommandOption[] = visibleSummaries.map((summary) => {
      const projectTitle = summary.projectId ? projectMap.get(summary.projectId) : undefined;
      const location = projectTitle ?? (summary.cwd ? compactFolder(summary.cwd) : undefined);
      return {
        value: `conversation:${summary.conversationId}`,
        label: summary.title.trim() || '未命名对话',
        description: location,
        icon: <MessageSquare />,
        group: '最近对话',
        keywords: [summary.cwd, projectTitle].filter((item): item is string => Boolean(item)),
      };
    });

    const quickActionOptions: CommandOption[] = [
      {
        value: 'action:new-conversation',
        label: '新建对话',
        icon: <Plus />,
        shortcut: newConversationShortcut,
        group: '快捷动作',
      },
      {
        value: 'action:toggle-sidebar',
        label: '切换对话侧栏展开 / 收起',
        icon: sidebarOpen ? <PanelLeftClose /> : <PanelLeftOpen />,
        shortcut: toggleSidebarShortcut,
        group: '快捷动作',
      },
    ];

    const navigationOptions: CommandOption[] = configuration.model.navigation.map(
      ({ id, title, icon: Icon }) => ({
        value: `page:${id}`,
        label: title,
        icon: <Icon />,
        group: '页面导航',
      }),
    );

    const skillOptions: CommandOption[] = agents.skills.catalog.map(({ skill }) => ({
      value: `skill:${skill.skillId}`,
      label: skill.name,
      description: skill.description || undefined,
      icon: <BookOpen />,
      group: '技能',
    }));

    options = [
      ...recentConversationOptions,
      ...quickActionOptions,
      ...navigationOptions,
      ...skillOptions,
    ];
  }

  const footer = hasMoreResults ? (
    <Button size="xs" variant="link" onClick={handleLoadMore}>
      加载更多结果
    </Button>
  ) : undefined;

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      options={options}
      onSelect={handleSelect}
      placeholder="搜索对话、项目、技能或输入指令…"
      footer={footer}
    />
  );
});
