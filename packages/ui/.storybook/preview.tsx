import { registerScrollbarVisibility } from '@batonai/ui';
import { TooltipProvider } from '@batonai/ui/components';
import type { Preview } from '@storybook/react-vite';
import { useLayoutEffect } from 'react';
import { CatalogNavigation } from '../stories/catalog-navigation';
import { applyTheme, getThemeMode, systemAppearance, type ThemeMode } from './theme';
import '@batonai/ui/styles.css';
import '../stories/catalog.css';

function ApplyTheme({ theme }: { theme: ThemeMode }) {
  useLayoutEffect(() => registerScrollbarVisibility(document), []);

  useLayoutEffect(() => {
    const update = () => applyTheme(theme);
    update();
    if (theme === 'system') {
      systemAppearance.addEventListener('change', update);
      return () => systemAppearance.removeEventListener('change', update);
    }
  }, [theme]);
  return null;
}

const preview: Preview = {
  globalTypes: {
    theme: {
      toolbar: {
        title: '主题',
        icon: 'mirror',
        items: [
          { value: 'system', title: '跟随系统', icon: 'browser' },
          { value: 'light', title: '亮色', icon: 'sun' },
          { value: 'dark', title: '暗色', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'system' },
  parameters: {
    layout: 'fullscreen',
    a11y: {
      test: 'error',
      config: {
        rules: [
          {
            id: 'color-contrast',
            // User-approved exception: composer-v6 requires 76% opacity (3.18:1 in light).
            // Only the decorative placeholder is exempt; editor text and other rules still run.
            selector: '*:not([data-slot="composer-placeholder"])',
          },
        ],
      },
    },
    backgrounds: { disable: true },
    options: {
      storySort: {
        order: [
          'Components',
          [
            'Button',
            'Primitives',
            'Forms',
            '智能体对话',
            'Overlays',
            'Feedback',
            'Lists and Search',
            'Kanban',
            'Desktop Layout',
            'Page Compositions',
            'Scrollbars',
            'Date and Time',
            'Data Display',
            'Run Details',
          ],
          'Foundations',
          ['Theme', 'Icons'],
        ],
      },
    },
  },
  decorators: [
    (Story, { globals, id, parameters, tags }) => {
      const theme = getThemeMode(globals.theme);
      const activeId =
        typeof parameters.catalogNavigationId === 'string' ? parameters.catalogNavigationId : id;
      return (
        <TooltipProvider>
          <ApplyTheme theme={theme} />
          {tags.includes('catalog') ? (
            <CatalogNavigation activeId={activeId} theme={theme}>
              <Story />
            </CatalogNavigation>
          ) : (
            <Story />
          )}
        </TooltipProvider>
      );
    },
  ],
};

export default preview;
