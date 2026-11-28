import { defineMessages, type ThemeAccent, type ThemeMode } from '@batonai/ui';

export const desktopMessages = defineMessages('desktop', {
  'zh-CN': {
    // Pages & navigation
    pageConversations: '对话',
    pageConversationDetail: '对话详情',
    pageNewConversation: '新对话',
    pageAgents: '智能体',
    pageCreateAgent: '创建智能体',
    pageAgentDetail: '智能体详情',
    pageSkills: '技能',
    pageSkillDetail: '技能详情',
    pageSettings: '设置',
    pageInbox: '收件箱',
    pageTasks: '任务',
    taskViewAll: '全部任务',
    taskViewMine: '我的任务',
    taskViewAgents: '我的智能体',
    taskViewUnread: '未读',
    pageProjects: '项目',
    pageNotFound: '找不到页面',
    pageUnavailable: '{title}页面暂未开放',
    untitledConversation: '未命名对话',

    // Shell chrome & top bar
    search: '搜索',
    collapseSidebar: '收起对话侧栏',
    expandSidebar: '展开对话侧栏',
    collapseWorkPanel: '收起工作面板',
    expandWorkPanel: '展开工作面板',
    reconnecting: '正在重新连接…',
    daemonFailed: '本地服务连接失败',
    discardChangesTitle: '放弃未保存的改动？',
    discard: '放弃',
    confirmAgentDraftClose: '放弃后将删除此智能体草稿。',
    confirmAgentLeave: '离开后，未保存的智能体改动将被丢弃。',
    confirmSkillLeave: '离开后，未保存的技能文件修改将被丢弃。',

    // Startup
    startingApp: '正在启动 BatonAI…',
    startupFailedTitle: 'BatonAI 启动失败',
    startupTask: '启动任务：{job}',
    startupDevtoolsHint: '错误详情和调用栈已输出到开发者工具控制台（视图 › 切换开发者工具）。',
    retry: '重试',

    // Command palette
    commandPlaceholder: '搜索对话、项目、技能或输入指令…',
    commandGroupRecent: '最近对话',
    commandGroupActions: '快捷动作',
    commandGroupNavigation: '页面导航',
    commandGroupSkills: '技能',
    commandGroupAppearance: '外观与语言',
    commandNewConversation: '新建对话',
    commandToggleSidebar: '切换对话侧栏',
    commandSwitchLanguage: '切换语言为 {language}',
    commandSwitchThemeMode: '切换外观为{mode}',
    commandSwitchAccent: '切换主题色为{accent}',
    loadMoreResults: '加载更多结果',

    // Appearance & language controls
    appearanceAndLanguage: '主题与语言',
    appearanceTitle: '外观',
    appearanceModeLabel: '显示模式',
    appearanceModeDescription: '默认跟随系统外观，也可以固定为浅色或深色。',
    accentColorLabel: '主题色',
    accentColorDescription: '一键切换主按钮、强调色与界面点缀令牌。',
    languageTitle: '语言',
    languageLabel: '界面语言',
    languageDescription: '切换后立即生效，无需重启应用。',
    themeModeSystem: '跟随系统',
    themeModeLight: '浅色',
    themeModeDark: '深色',
    accentOcean: '海湾蓝',
    accentIndigo: '靛蓝',
    accentViolet: '紫罗兰',
    accentEmerald: '翡翠绿',
    accentAmber: '琥珀橙',
    accentRose: '玫瑰红',
    accentCurrent: '当前主题色：{accent}',
  },
  'en-US': {
    // Pages & navigation
    pageConversations: 'Conversations',
    pageConversationDetail: 'Conversation',
    pageNewConversation: 'New Conversation',
    pageAgents: 'Agents',
    pageCreateAgent: 'Create Agent',
    pageAgentDetail: 'Agent Details',
    pageSkills: 'Skills',
    pageSkillDetail: 'Skill Details',
    pageSettings: 'Settings',
    pageInbox: 'Inbox',
    pageTasks: 'Tasks',
    taskViewAll: 'All issues',
    taskViewMine: 'My issues',
    taskViewAgents: 'My agents',
    taskViewUnread: 'Unread',
    pageProjects: 'Projects',
    pageNotFound: 'Page not found',
    pageUnavailable: '{title} is not available yet',
    untitledConversation: 'Untitled conversation',

    // Shell chrome & top bar
    search: 'Search',
    collapseSidebar: 'Collapse conversation sidebar',
    expandSidebar: 'Expand conversation sidebar',
    collapseWorkPanel: 'Collapse WorkPanel',
    expandWorkPanel: 'Expand WorkPanel',
    reconnecting: 'Reconnecting…',
    daemonFailed: 'Local service disconnected',
    discardChangesTitle: 'Discard unsaved changes?',
    discard: 'Discard',
    confirmAgentDraftClose: 'Discarding will delete this agent draft.',
    confirmAgentLeave: 'Leaving will discard unsaved agent changes.',
    confirmSkillLeave: 'Leaving will discard unsaved skill file changes.',

    // Startup
    startingApp: 'Starting BatonAI…',
    startupFailedTitle: 'Failed to start BatonAI',
    startupTask: 'Startup task: {job}',
    startupDevtoolsHint:
      'Error details and stack trace have been logged to the Developer Tools console (View › Toggle Developer Tools).',
    retry: 'Retry',

    // Command palette
    commandPlaceholder: 'Search conversations, projects, skills, or commands…',
    commandGroupRecent: 'Recent conversations',
    commandGroupActions: 'Quick actions',
    commandGroupNavigation: 'Navigation',
    commandGroupSkills: 'Skills',
    commandGroupAppearance: 'Appearance & Language',
    commandNewConversation: 'New conversation',
    commandToggleSidebar: 'Toggle conversation sidebar',
    commandSwitchLanguage: 'Switch language to {language}',
    commandSwitchThemeMode: 'Switch appearance to {mode}',
    commandSwitchAccent: 'Switch theme color to {accent}',
    loadMoreResults: 'Load more results',

    // Appearance & language controls
    appearanceAndLanguage: 'Theme & Language',
    appearanceTitle: 'Appearance',
    appearanceModeLabel: 'Theme Mode',
    appearanceModeDescription:
      'Follows your system appearance by default, or lock to light or dark.',
    accentColorLabel: 'Theme Color',
    accentColorDescription:
      'One-click switch for accent, links, primary actions, and shell tint tokens.',
    languageTitle: 'Language',
    languageLabel: 'Display Language',
    languageDescription: 'Applies immediately across the app without restarting.',
    themeModeSystem: 'System',
    themeModeLight: 'Light',
    themeModeDark: 'Dark',
    accentOcean: 'Ocean',
    accentIndigo: 'Indigo',
    accentViolet: 'Violet',
    accentEmerald: 'Emerald',
    accentAmber: 'Amber',
    accentRose: 'Rose',
    accentCurrent: 'Current theme color: {accent}',
  },
});

const staticPageTitleMap = {
  'agent-conversation.list': 'pageConversations',
  'agent-conversation.detail': 'pageConversationDetail',
  'agent-conversation.draft': 'pageNewConversation',
  'agent.list': 'pageAgents',
  'agent.draft': 'pageCreateAgent',
  'agent.detail': 'pageAgentDetail',
  'skill.list': 'pageSkills',
  'skill.detail': 'pageSkillDetail',
  settings: 'pageSettings',
  inbox: 'pageInbox',
  tasks: 'pageTasks',
  projects: 'pageProjects',
} as const;

export function resolveDesktopPageTitle(pageId: string, fallback: string): string {
  const key = staticPageTitleMap[pageId as keyof typeof staticPageTitleMap];
  return key ? desktopMessages.t(key) : fallback;
}

export function getThemeModeLabel(mode: ThemeMode): string {
  switch (mode) {
    case 'system':
      return desktopMessages.t('themeModeSystem');
    case 'light':
      return desktopMessages.t('themeModeLight');
    case 'dark':
      return desktopMessages.t('themeModeDark');
  }
}

export function getThemeAccentLabel(accent: ThemeAccent): string {
  switch (accent) {
    case 'ocean':
      return desktopMessages.t('accentOcean');
    case 'indigo':
      return desktopMessages.t('accentIndigo');
    case 'violet':
      return desktopMessages.t('accentViolet');
    case 'emerald':
      return desktopMessages.t('accentEmerald');
    case 'amber':
      return desktopMessages.t('accentAmber');
    case 'rose':
      return desktopMessages.t('accentRose');
  }
}
