import { i18n } from '@batonai/ui';
import { TooltipProvider } from '@batonai/ui/components';
import { createRoot } from 'react-dom/client';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { ConversationDetail } from '../../../packages/features/agent-conversation/src/views/detail/conversation-detail';
import { prepareAssembly } from './extended-fixtures';
import { container, conversation, noop, service, sideLayout, summary, workspace } from './fixtures';
import nativeHtml from './native-fixture.html?raw';
import '@batonai/ui/styles.css';

const params = new URLSearchParams(location.search);
const kind = params.get('kind') ?? 'web';
document.documentElement.classList.toggle('dark', params.get('theme') === 'dark');
document.documentElement.dataset.theme = params.get('theme') ?? 'light';
i18n.setLocale('en-US');
prepareAssembly();
conversation.turnIds = ['earlier-1', 'earlier-2', 't1', 't2'];
conversation.orderedTurnIds = conversation.turnIds;
conversation.recentTurnIds = conversation.turnIds;
Object.assign(service, {
  updateWebPreview: (command: unknown) => window.nativePanel.update(command),
});
const path =
  kind === 'pdf' ? 'conversation.pdf' : kind === 'image' ? 'chart.svg' : 'conversation.html';
const tab =
  kind === 'web'
    ? {
        key: 'web:local',
        kind: 'web',
        url: 'http://127.0.0.1:8765/docs/ui-acceptance/conversation-stream-v5/native-fixture.html',
      }
    : { key: `file:${path}`, kind: 'file', root: summary.cwd, path };
if (kind === 'pdf') {
  const document = await (await fetch('./native-fixture.pdf')).blob();
  workspace.files.set(path, { status: 'ready', value: { kind: 'pdf', document } });
} else if (kind === 'image') {
  const image = await (await fetch(`./image-fixture-${params.get('theme') ?? 'light'}.svg`)).blob();
  workspace.files.set(path, { status: 'ready', value: { kind: 'image', image } });
} else if (kind === 'html') {
  const text = nativeHtml;
  workspace.files.set(path, { status: 'ready', value: { kind: 'html', text, truncated: false } });
}
sideLayout.tabs.push(tab);
sideLayout.active = tab.key;
sideLayout.open = true;
const root = document.getElementById('root');
if (!root) {
  throw new Error('Native preview root is missing');
}
createRoot(root).render(
  <InstantiationContext instantiationService={container}>
    <TooltipProvider>
      <div className="baton-conversation flex h-screen min-w-0 bg-background">
        <ConversationDetail
          conversationId="stream"
          tabScope={{}}
          onOpenList={noop}
          onOpenConversation={noop}
        />
      </div>
    </TooltipProvider>
  </InstantiationContext>,
);
