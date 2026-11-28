import { i18n } from '@batonai/ui';
import { TooltipProvider } from '@batonai/ui/components';
import { createRoot } from 'react-dom/client';
import { ArchivedScene } from './archived-scene';
import { AssemblyScene } from './assembly-scene';
import { ChromeScene } from './chrome-scene';
import { ComposerScene } from './composer-scene';
import { ContentScene } from './content-scene';
import { InspectorLiveScene } from './inspector-live-scene';
import { InspectorScene } from './inspector-scene';
import { InteractionScene } from './interaction-scene';
import { NavigationScene } from './navigation-scene';
import { PanelsScene } from './panels-scene';
import { PickerScene } from './picker-scene';
import { QueueScene } from './queue-scene';
import { SentMediaScene } from './sent-media-scene';
import { StatusScene } from './status-scene';
import { StreamScene } from './stream-scene';
import { SuggestionScene } from './suggestion-scene';
import '@batonai/ui/styles.css';

const params = new URLSearchParams(location.search);
const theme = params.get('theme') ?? 'light';
document.documentElement.classList.toggle('dark', theme === 'dark');
document.documentElement.dataset.theme = theme;
i18n.setLocale('en-US');
const root = document.getElementById('root');
if (!root) {
  throw new Error('Acceptance root missing');
}
const frame = params.get('frame') ?? 'chrome';
createRoot(root).render(
  <TooltipProvider>
    {frame.startsWith('assembly-') ? (
      <AssemblyScene variant={frame.slice(9)} />
    ) : frame.startsWith('live-inspector-') ? (
      <InspectorLiveScene variant={frame.slice(15)} />
    ) : frame === 'sent-media' ? (
      <SentMediaScene />
    ) : frame === 'archived' ? (
      <ArchivedScene />
    ) : frame.startsWith('inspector-') ? (
      <InspectorScene variant={frame.slice(10)} />
    ) : frame.startsWith('status-') ? (
      <StatusScene variant={frame.slice(7)} />
    ) : frame.startsWith('navigation-') ? (
      <NavigationScene variant={frame.slice(11)} />
    ) : frame.startsWith('interaction-') ? (
      <InteractionScene variant={frame.slice(12)} />
    ) : frame.startsWith('queue-') ? (
      <QueueScene variant={frame.slice(6)} />
    ) : frame.startsWith('content-') ? (
      <ContentScene variant={frame.slice(8)} />
    ) : frame.startsWith('stream-') ? (
      <StreamScene variant={frame.slice(7)} />
    ) : frame.startsWith('suggestion-') ? (
      <SuggestionScene variant={frame.slice(11)} />
    ) : frame.startsWith('panel-') ? (
      <PanelsScene variant={frame.slice(6)} />
    ) : frame.startsWith('picker-') ? (
      <PickerScene variant={frame.slice(7)} />
    ) : frame.startsWith('composer-') ? (
      <ComposerScene variant={frame.slice(9)} />
    ) : (
      <ChromeScene>{frame === 'welcome' && <ComposerScene variant="welcome" />}</ChromeScene>
    )}
  </TooltipProvider>,
);
