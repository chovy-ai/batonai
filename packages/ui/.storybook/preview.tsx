import type { Preview } from '@storybook/react-vite';
import { useLayoutEffect } from 'react';
import { CatalogNavigation } from '../stories/catalog-navigation';
import { applyTheme, getThemeMode, systemAppearance, type ThemeMode } from './theme';
import '@batonai/ui/styles.css';
import '../stories/catalog.css';

function ApplyTheme({ theme }: { theme: ThemeMode }) {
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
    backgrounds: { disable: true },
    options: {
      storySort: {
        order: [
          'Components',
          [
            'Button',
            'Primitives',
            'Forms',
            'Overlays',
            'Feedback',
            'Lists and Search',
            'Desktop Layout',
            'Dates and Details',
          ],
          'Foundations',
          ['Theme', 'Icons'],
        ],
      },
    },
  },
  decorators: [
    (Story, { globals, id, tags }) => {
      const theme = getThemeMode(globals.theme);
      return (
        <>
          <ApplyTheme theme={theme} />
          {tags.includes('catalog') ? (
            <CatalogNavigation activeId={id} theme={theme}>
              <Story />
            </CatalogNavigation>
          ) : (
            <Story />
          )}
        </>
      );
    },
  ],
};

export default preview;
