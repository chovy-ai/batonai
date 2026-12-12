import type { useTheme } from '@batonai/ui';
import { Monitor, Moon, Sun } from '@batonai/ui/icons';
import type { desktopMessages } from '../../desktop-i18n';
import type { PaletteItem } from './command-palette-actions';

export function buildThemePaletteItems(
  theme: ReturnType<typeof useTheme>,
  t: typeof desktopMessages.t,
): PaletteItem[] {
  return [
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
}
