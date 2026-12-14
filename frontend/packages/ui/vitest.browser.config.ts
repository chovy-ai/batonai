import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [storybookTest({ configDir: './.storybook' })],
  optimizeDeps: {
    include: [
      'storybook/internal/core-events',
      '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview',
    ],
  },
  test: {
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        contextOptions: {
          colorScheme: 'light',
          reducedMotion: 'reduce',
        },
      }),
      instances: [{ browser: 'chromium' }],
    },
  },
});
