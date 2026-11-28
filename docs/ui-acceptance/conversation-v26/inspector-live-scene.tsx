import { useMemo, useState } from 'react';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { ConversationSidePanel } from '../../../packages/features/agent-conversation/src/views/side/conversation-side-panel';
import type { SidePlaceholderTab } from '../../../packages/features/agent-conversation/src/views/side/conversation-side-tab-utils';
import { useConversationSide } from '../../../packages/features/agent-conversation/src/views/side/use-conversation-side';
import { inspectorContainer } from './inspector-live-fixtures';

export function InspectorLiveScene({ variant }: { variant: string }) {
  const container = useMemo(() => inspectorContainer(variant), [variant]);
  return (
    <InstantiationContext instantiationService={container}>
      <main
        data-slot="inspector-live-scene"
        className="flex h-150 w-95 max-w-full bg-sidebar"
        style={{ margin: 40 }}
      >
        <Panel variant={variant} />
      </main>
    </InstantiationContext>
  );
}
function Panel({ variant }: { variant: string }) {
  const [tab, setTab] = useState<SidePlaceholderTab>(
    variant === 'preview-empty' ? 'preview' : null,
  );
  const scope = useMemo(() => ({}), []);
  const side = useConversationSide('stream');
  return (
    <ConversationSidePanel
      conversationId="stream"
      tabScope={scope}
      side={side}
      placeholderTab={tab}
      onPlaceholderTabChange={setTab}
    />
  );
}
