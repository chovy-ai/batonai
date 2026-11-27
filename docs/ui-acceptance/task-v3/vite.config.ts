import { fileURLToPath } from 'node:url';
import react from '../../../apps/desktop/node_modules/@vitejs/plugin-react/dist/index.js';
import { defineConfig } from '../../../apps/desktop/node_modules/vite/dist/node/index.js';
import tailwind from '../../../packages/ui/node_modules/@tailwindcss/vite/dist/index.mjs';

const root = fileURLToPath(new URL('../../..', import.meta.url));
export default defineConfig({
  root,
  plugins: [react(), tailwind()],
  resolve: {
    dedupe: ['react', 'react-dom', 'mobx'],
    alias: [
      {
        find: /^mobx$/,
        replacement: `${root}/packages/features/agent-conversation/node_modules/mobx/dist/mobx.esm.js`,
      },
      { find: /^@batonai\/ui$/, replacement: `${root}/packages/ui/src/index.ts` },
      { find: /^@batonai\/ui\/components$/, replacement: `${root}/packages/ui/src/components.ts` },
      { find: /^@batonai\/ui\/icons$/, replacement: `${root}/packages/ui/src/icons.ts` },
      { find: /^@batonai\/ui\/styles.css$/, replacement: `${root}/packages/ui/src/styles.css` },
      { find: /^react$/, replacement: `${root}/apps/desktop/node_modules/react/index.js` },
      { find: /^react\//, replacement: `${root}/apps/desktop/node_modules/react/` },
      { find: /^react-dom$/, replacement: `${root}/apps/desktop/node_modules/react-dom/index.js` },
      { find: /^react-dom\//, replacement: `${root}/apps/desktop/node_modules/react-dom/` },
    ],
  },
  server: { host: '127.0.0.1', port: 6328, strictPort: true },
});
