import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { ConversationStreamState } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentChatConversation } from './agent-chat-conversation';
import { AgentChatStatus } from './agent-chat-status';
import { AgentNewChatPage } from './agent-new-chat-page';

export const AgentChatContent = observer(function AgentChatContent({
  agentId,
  sessionId,
  tabScope,
  onOpenAgents,
  onLeaveMissing,
  onCreated,
}: {
  readonly agentId: string;
  readonly sessionId?: string;
  readonly tabScope: object;
  readonly onOpenAgents: () => void;
  readonly onLeaveMissing: () => void;
  readonly onCreated: (id: string) => void;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const agentLoad = service.edit(agentId);
  const session = sessionId ? service.chatSession(sessionId) : undefined;

  if (sessionId && service.isChatMissing(sessionId)) {
    return (
      <ConversationStreamState
        state="missing"
        title={t('chatNotFound')}
        description={t('chatMayBeDeleted')}
        actionLabel={t('backToChatList')}
        onAction={onLeaveMissing}
      />
    );
  }
  if (!agent && agentLoad?.status === 'error') {
    return (
      <ConversationStreamState
        state="missing"
        title={t('openAgentFailed')}
        description={agentLoad.error?.message}
        actionLabel={t('backToAgentList')}
        onAction={onOpenAgents}
      />
    );
  }
  if (!agent || (sessionId && (!session || session.sync.status === 'loading'))) {
    return (
      <div className="mx-auto w-full max-w-(--baton-reading-width) px-5 py-6">
        <ConversationStreamState state="loading" title={t('chatLoading')} />
      </div>
    );
  }
  if (!sessionId) {
    return (
      <>
        <AgentChatStatus agentId={agentId} />
        <AgentNewChatPage agentId={agentId} onOpen={onCreated} />
      </>
    );
  }
  const hasBody =
    session && (session.sync.status !== 'error' || session.seq > 0 || session.pending.size > 0);
  return (
    <>
      <AgentChatStatus agentId={agentId} sessionId={sessionId} />
      {hasBody && (
        <AgentChatConversation
          key={sessionId}
          agentId={agentId}
          sessionId={sessionId}
          tabScope={tabScope}
        />
      )}
    </>
  );
});
