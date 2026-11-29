import { useService } from '@batonai/bedrock/di/react';
import {
  DelegationComposer,
  DelegationEntry,
  DelegationRunningBar,
} from '@batonai/delegation-base/views';
import { SessionTranscript } from '@batonai/session-base/views';
import { Button } from '@batonai/ui/components';
import { ArrowLeft } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';

const slots = { delegation: DelegationEntry };
export const AgentChatPage = observer(function AgentChatPage({
  agentId,
  sessionId,
  tabScope,
  onBack,
}: {
  readonly agentId: string;
  readonly sessionId: string;
  readonly tabScope: object;
  readonly onBack: () => void;
}) {
  const service = useService(IAgentService),
    agent = service.agent(agentId),
    chat = service.chats(agentId).sessions.get(sessionId),
    key = `agent-session:${sessionId}`;
  const readOnly = Boolean(agent?.archivedAt || chat?.archived);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-11 shrink-0 items-center gap-2 px-3 ring-shadow-divider">
        <Button variant="ghost" size="icon-xs" aria-label="返回智能体" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <span className="text-label text-muted-foreground">{agent?.name}</span>
        <span className="truncate text-label font-medium">{chat?.title || '新对话'}</span>
      </header>
      <SessionTranscript sessionKey={key} tabScope={tabScope} slots={slots} readOnly={readOnly} />
      <div className="mx-auto w-full max-w-(--baton-conversation-width) px-5 pb-4">
        <DelegationRunningBar kind="agent" id={sessionId} />
        <DelegationComposer sessionKey={key} readOnly={readOnly} />
      </div>
    </div>
  );
});
