import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}', 'stories/conversation/*.test.tsx'],
    setupFiles: ['./src/test-support/setup.ts'],
  },
});
