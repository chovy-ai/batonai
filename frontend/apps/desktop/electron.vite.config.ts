import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

/** The deployed cloud server (Lighthouse, no domain or TLS yet); same as the daemon default. */
const defaultServerUrl = 'http://101.33.221.22';
/**
 * The cloud server the renderer uploads attachments to: BATONAI_SERVER_URL at build time, the
 * deployed server when unset, and no cloud when set to an empty string.
 */
const cloudServerUrl = cloudServer(process.env.BATONAI_SERVER_URL ?? defaultServerUrl);
/** Presigned object storage URLs (Tencent COS) that uploads and previews use. */
const objectStorage = 'https://*.myqcloud.com';

function cloudServer(value: string | undefined): string {
  if (!value) {
    return '';
  }
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`BATONAI_SERVER_URL must be an http(s) URL, got ${value}`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/u, '')}`;
}

function cloudPolicy(html: string): string {
  if (!cloudServerUrl) {
    return html;
  }
  return html
    .replace(
      "connect-src 'self'",
      `connect-src 'self' ${new URL(cloudServerUrl).origin} ${objectStorage}`,
    )
    .replace("img-src 'self'", `img-src 'self' ${objectStorage}`);
}

export default defineConfig(({ command }) => ({
  main: {
    build: {
      externalizeDeps: { exclude: ['@batonai/bedrock', '@batonai/infra', '@batonai/proto'] },
    },
  },
  preload: { build: { rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: {
    define: { 'import.meta.env.BATONAI_SERVER_URL': JSON.stringify(cloudServerUrl) },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'cloud-csp',
        transformIndexHtml: { order: 'pre', handler: cloudPolicy },
      },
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
