import {
  DOCS_RENDERED,
  GLOBALS_UPDATED,
  SET_GLOBALS,
  STORY_RENDERED,
} from 'storybook/internal/core-events';
import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';
import { applyTheme, getThemeMode, SET_THEME_EVENT, systemAppearance } from './theme';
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
  layoutCustomisations: {
    showSidebar: (state, showSidebar) =>
      state.index?.[state.storyId ?? '']?.tags.includes('catalog') ? false : showSidebar,
    showPanel: (state, showPanel) =>
      state.index?.[state.storyId ?? '']?.tags.includes('catalog') ? false : showPanel,
    showToolbar: (state, showToolbar) =>
      state.index?.[state.storyId ?? '']?.tags.includes('catalog') ? false : showToolbar,
  },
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
  // The catalog sidebar's theme switch runs in the preview; updating the global here keeps
  // the toolbar, the URL and the preview in sync.
  api.on(SET_THEME_EVENT, ({ theme }: { theme?: unknown }) => {
    api.updateGlobals({ theme: getThemeMode(theme) });
  });
  // Storybook's mobile navigation reads the stored sidebar state independently of showSidebar.
  const syncCatalogNavigation = () => {
    const usesCatalog = api.getCurrentStoryData()?.tags?.includes('catalog') ?? false;
    document.documentElement.toggleAttribute('data-baton-catalog', usesCatalog);
    if (usesCatalog) {
      api.setMobileNavigation(false);
    }
  };
  api.on(STORY_RENDERED, syncCatalogNavigation);
  api.on(DOCS_RENDERED, syncCatalogNavigation);
});
systemAppearance.addEventListener('change', syncTheme);
