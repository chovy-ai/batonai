import type { SettingsNavGroup } from '@batonai/ui/components';
import {
  Bot,
  FileDiff,
  Info,
  Keyboard,
  MessageSquareText,
  Palette,
  Settings2,
  Sparkles,
} from '@batonai/ui/icons';
import type { SettingsSectionId } from '../settings/contract/settings.interface';
import type { settingsMessages } from './settings-i18n';

export function buildSettingsNavGroups(t: typeof settingsMessages.t): readonly SettingsNavGroup[] {
  return [
    {
      id: 'preferences',
      label: t('groupPreferences'),
      headingHidden: true,
      items: [
        {
          id: 'general',
          label: t('navGeneral'),
          icon: <Settings2 />,
          keywords: ['language', 'time', 'sidebar', 'confirm', '语言', '时间', '侧边栏', '确认'],
        },
        {
          id: 'appearance',
          label: t('navAppearance'),
          icon: <Palette />,
          keywords: [
            'theme',
            'contrast',
            'glass',
            'width',
            'font',
            '主题',
            '字体',
            '宽度',
            '毛玻璃',
          ],
        },
        {
          id: 'chat',
          label: t('navChat'),
          icon: <MessageSquareText />,
          keywords: ['composer', 'enter', 'steer', 'queue', 'tool', '发送', '追问', '工具'],
        },
        {
          id: 'diffs',
          label: t('navDiffs'),
          icon: <FileDiff />,
          keywords: ['diff', 'split', 'unified', 'whitespace', 'color', '差异', '分栏', '配色'],
        },
        {
          id: 'keybindings',
          label: t('navKeybindings'),
          icon: <Keyboard />,
          keywords: ['shortcut', 'hotkey', 'keyboard', '快捷键'],
        },
      ],
    },
    {
      id: 'workspace',
      label: t('groupWorkspace'),
      items: [
        {
          id: 'agents',
          label: t('navAgents'),
          icon: <Sparkles />,
          keywords: ['agent', 'router', 'assistant', 'skill', '智能体', '助理', '技能'],
        },
        {
          id: 'providers',
          label: t('navProviders'),
          icon: <Bot />,
          keywords: ['codex', 'claude', 'antigravity', 'runtime', '模型'],
        },
      ],
    },
    {
      id: 'more',
      label: t('groupMore'),
      headingHidden: true,
      items: [
        {
          id: 'about',
          label: t('navAbout'),
          icon: <Info />,
          keywords: ['version', 'github', 'storage', '版本', '关于'],
        },
      ],
    },
  ];
}

export function buildSettingsSectionLabels(
  t: typeof settingsMessages.t,
): Record<SettingsSectionId, string> {
  return {
    general: t('navGeneral'),
    appearance: t('navAppearance'),
    chat: t('navChat'),
    diffs: t('navDiffs'),
    keybindings: t('navKeybindings'),
    agents: t('navAgents'),
    providers: t('navProviders'),
    about: t('navAbout'),
  };
}
