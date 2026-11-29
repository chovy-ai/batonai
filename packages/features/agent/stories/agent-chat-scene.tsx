import { InstantiationContext } from '@batonai/bedrock/di/react';
import { memo, useEffect, useMemo } from 'react';
import { AgentChatPage } from '../src/views/chat/agent-chat-page';
import { AgentNewChatPage } from '../src/views/chat/agent-new-chat-page';
import type { AgentConfigFixture } from './agent-config-fixture';

const noop = () => {};
export const AgentChatScene = memo(function AgentChatScene({
  fixture,
  newChat = false,
}: {
  fixture: AgentConfigFixture;
  newChat?: boolean;
}) {
  const tabScope = useMemo(() => ({}), []);
  useEffect(() => () => fixture.dispose(), [fixture]);
  return (
    <InstantiationContext instantiationService={fixture.container}>
      <div className="h-dvh bg-background text-foreground">
        {newChat ? (
          <AgentNewChatPage agentId={fixture.agentId} onBack={noop} onOpen={noop} />
        ) : (
          <AgentChatPage
            agentId={fixture.agentId}
            sessionId="chat-fixture"
            tabScope={tabScope}
            onBack={noop}
          />
        )}
      </div>
    </InstantiationContext>
  );
});
