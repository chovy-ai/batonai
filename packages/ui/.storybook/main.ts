import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/react-vite';
import tailwindcss from '@tailwindcss/vite';
import { mergeConfig, normalizePath } from 'vite';

const outputDirectory = normalizePath(fileURLToPath(new URL('../out', import.meta.url)));

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../stories/**/*.stories.tsx', '../browser/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-vitest'],
  core: { disableWhatsNewNotifications: true, disableTelemetry: true },
  features: {
    sidebarOnboardingChecklist: false,
    menuOnboardingChecklist: false,
    changeDetection: false,
  },
  async viteFinal(config) {
    return mergeConfig(config, {
      plugins: [tailwindcss()],
      // The lazy Monaco worker is otherwise discovered after Storybook has mounted.
      optimizeDeps: { include: ['monaco-editor/esm/vs/editor/editor.worker.js'] },
      // Static builds and test reports can be written while the preview is open.
      server: { watch: { ignored: [outputDirectory, `${outputDirectory}/**`] } },
    });
  },
};

export default config;
