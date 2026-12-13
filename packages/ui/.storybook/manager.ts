import { GLOBALS_UPDATED, SET_GLOBALS } from 'storybook/internal/core-events';
import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';
import { applyTheme, getThemeMode, systemAppearance } from './theme';
import '../src/tokens.css';
import './manager.css';

const labels: Record<string, string> = {
  Components: '组件',
  Button: '按钮',
  Workbench: '样式工作台',
  Primitives: '基础组件',
  Overview: '总览',
  Foundations: '基础',
  Icons: '图标',
  Catalog: '图标一览',
  Theme: '主题',
  Tokens: '主题变量',
};

function managerTheme(base: 'light' | 'dark') {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(`--baton-${name}`).trim();
  const canvas = token('background');
  const sidebar = token('sidebar');
  const panel = token('card');
  const text = token('foreground');
  const muted = token('muted-foreground');
  const border = token('border');
  const radius = Number.parseFloat(token('radius-lg')) || 8;

  return create({
    base,
    brandTitle: 'UI',
    brandTarget: '_self',
    fontBase:
      '-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", system-ui, sans-serif',
    fontCode:
      'ui-monospace, "SF Mono", "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
    colorPrimary: token('primary'),
    colorSecondary: token('primary'),
    appBg: sidebar,
    appContentBg: panel,
    appHoverBg: token('accent'),
    appPreviewBg: canvas,
    appBorderColor: border,
    appBorderRadius: radius,
    textColor: text,
    textInverseColor: token('primary-foreground'),
    textMutedColor: muted,
    barBg: canvas,
    barTextColor: muted,
    barHoverColor: text,
    barSelectedColor: text,
    inputBg: token('popover'),
    inputBorder: token('input'),
    inputTextColor: text,
    inputBorderRadius: radius,
  });
}

// Use the link's theme before the preview sends its globals.
const urlGlobals = new URLSearchParams(window.location.search).get('globals') ?? '';
let mode = getThemeMode(urlGlobals.match(/(?:^|;)theme:(\w+)(?:;|$)/)?.[1]);
let theme = applyTheme(mode);

addons.setConfig({
  theme: managerTheme(theme),
  navSize: 224,
  sidebar: { renderLabel: (item) => labels[item.name] ?? item.name },
});

function syncTheme() {
  const nextTheme = applyTheme(mode);
  if (nextTheme !== theme) {
    theme = nextTheme;
    addons.setConfig({ theme: managerTheme(theme) });
  }
}

function onGlobals({ globals }: { globals: { theme?: unknown } }) {
  mode = getThemeMode(globals.theme);
  syncTheme();
}

addons.register('batonai/theme', (api) => {
  api.on(SET_GLOBALS, onGlobals);
  api.on(GLOBALS_UPDATED, onGlobals);
});
systemAppearance.addEventListener('change', syncTheme);
