import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['../../packages/features/daemon-status/src/test-support/setup.ts'],
  },
});
