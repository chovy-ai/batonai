import { i18n } from '@batonai/ui';
import { TooltipProvider } from '@batonai/ui/components';
import { createRoot } from 'react-dom/client';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { container } from './fixtures';
import frames from './frames.json';
import { Scene } from './scenes';
import '@batonai/ui/styles.css';

const params = new URLSearchParams(location.search);
const frame = frames.find((frame) => frame.id === params.get('frame')) ?? frames[0];
document.documentElement.classList.toggle('dark', params.get('theme') === 'dark');
document.documentElement.dataset.theme = params.get('theme') ?? 'light';
i18n.setLocale('en-US');
const root = document.getElementById('root');
if (!root) {
  throw new Error('Preview root is missing');
}
createRoot(root).render(
  <InstantiationContext instantiationService={container}>
    <TooltipProvider>
      <main
        data-frame={frame.id}
        style={{
          width: params.has('application') ? '100%' : frame.width,
          minHeight: frame.height,
          background: 'var(--baton-surface-canvas)',
        }}
      >
        <Scene id={params.has('application') ? 'application' : frame.id} />
      </main>
    </TooltipProvider>
  </InstantiationContext>,
);
