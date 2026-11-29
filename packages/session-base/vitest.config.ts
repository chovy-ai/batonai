import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    exclude: [...configDefaults.exclude, '**/test-support/**'],
    setupFiles: ['./src/test-support/setup.ts'],
  },
});
