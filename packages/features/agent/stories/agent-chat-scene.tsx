import { InstantiationContext } from '@batonai/bedrock/di/react';
import { memo, useEffect, useMemo } from 'react';
import { AgentChatPage } from '../src/views/chat/agent-chat-page';
import type { AgentConfigFixture } from './agent-config-fixture';

const noop = () => {};
const skipNavigation = () => false;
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
      <div className="flex h-dvh bg-background text-foreground">
        <AgentChatPage
          agentId={fixture.agentId}
          sessionId={newChat ? undefined : 'chat-fixture'}
          tabScope={tabScope}
          onBack={noop}
          onNew={noop}
          onOpen={noop}
          onCreated={skipNavigation}
        />
      </div>
    </InstantiationContext>
  );
});
