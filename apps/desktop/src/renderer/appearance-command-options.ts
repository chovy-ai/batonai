import type { Locale, LocaleDescriptor, ThemeAccent, ThemeMode } from '@batonai/ui';
import type { CommandOption } from '@batonai/ui/components';
import { Monitor, Moon, Palette, Sun } from '@batonai/ui/icons';
import { createElement } from 'react';
import { desktopMessages, getThemeAccentLabel, getThemeModeLabel } from './desktop-i18n';

export function buildAppearanceCommandOptions({
  locale,
  locales,
  mode,
  modes,
  accent,
  accents,
}: {
  readonly locale: Locale;
  readonly locales: readonly LocaleDescriptor[];
  readonly mode: ThemeMode;
  readonly modes: readonly ThemeMode[];
  readonly accent: ThemeAccent;
  readonly accents: readonly ThemeAccent[];
}): CommandOption[] {
  const group = desktopMessages.t('commandGroupAppearance');
  return [
    ...locales
      .filter((item) => item.code !== locale)
      .map((item) => ({
        value: `locale:${item.code}`,
        label: desktopMessages.t('commandSwitchLanguage', { language: item.nativeLabel }),
        icon: createElement(Palette),
        group,
        keywords: ['language', 'locale', '语言', item.label, item.nativeLabel],
      })),
    ...modes
      .filter((item) => item !== mode)
      .map((item) => ({
        value: `theme-mode:${item}`,
        label: desktopMessages.t('commandSwitchThemeMode', { mode: getThemeModeLabel(item) }),
        icon: createElement(item === 'light' ? Sun : item === 'dark' ? Moon : Monitor),
        group,
        keywords: ['theme', 'dark', 'light', '外观', '主题', item],
      })),
    ...accents
      .filter((item) => item !== accent)
      .map((item) => ({
        value: `theme-accent:${item}`,
        label: desktopMessages.t('commandSwitchAccent', { accent: getThemeAccentLabel(item) }),
        icon: createElement(Palette),
        group,
        keywords: ['accent', 'color', 'theme', '主题色', '颜色', item],
      })),
  ];
}
