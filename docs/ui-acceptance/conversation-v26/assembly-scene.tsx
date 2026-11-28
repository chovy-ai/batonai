import { useMemo } from 'react';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { ConversationCapabilitiesContext } from '../../../packages/features/agent-conversation/src/views/conversation-capabilities-context';
import { ConversationDetail } from '../../../packages/features/agent-conversation/src/views/detail/conversation-detail';
import { assemblyContainer } from './assembly-fixtures';
import { ChromeScene } from './chrome-scene';
import { noop } from './stream-fixtures';

const capabilities = { onOpenInEditor: noop, sideConversationEntries: true };

export function AssemblyScene({ variant }: { variant: string }) {
  const sourceHeight = variant === 'three-pane-spec';
  const scene = sourceHeight ? 'three-pane' : variant;
  const container = useMemo(() => assemblyContainer(scene), [scene]);
  const scope = useMemo(() => ({}), []);
  return (
    <InstantiationContext instantiationService={container}>
      <div className="size-full" style={sourceHeight ? { height: 720 } : undefined}>
        <ChromeScene variant={scene} height={sourceHeight ? 'container' : 'viewport'}>
          <ConversationCapabilitiesContext value={capabilities}>
            <ConversationDetail
              conversationId="stream"
              tabScope={scope}
              onOpenList={noop}
              onOpenConversation={noop}
            />
          </ConversationCapabilitiesContext>
        </ChromeScene>
      </div>
    </InstantiationContext>
  );
}
