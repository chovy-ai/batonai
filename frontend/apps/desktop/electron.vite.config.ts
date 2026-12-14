import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
export default defineConfig(({ command }) => ({
  main: {
    build: {
      externalizeDeps: { exclude: ['@batonai/bedrock', '@batonai/infra', '@batonai/proto'] },
    },
  },
  preload: { build: { rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'development-csp',
        apply: 'serve',
        transformIndexHtml: {
          order: 'pre',
          handler: (html) =>
            html
              .replace("script-src 'self'", "script-src 'self' 'nonce-batonai-dev'")
              .replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:*"),
        },
      },
    ],
    html: command === 'serve' ? { cspNonce: 'batonai-dev' } : {},
    server: { host: '127.0.0.1', strictPort: Boolean(process.env.BATONAI_DAEMON_ENDPOINT) },
  },
}));
