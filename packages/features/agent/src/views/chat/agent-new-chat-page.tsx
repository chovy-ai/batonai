import { useService } from '@batonai/bedrock/di/react';
import { DelegationComposer } from '@batonai/delegation-base/views';
import { usePersistCallback } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { ArrowLeft, FolderOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
export const AgentNewChatPage = observer(function AgentNewChatPage({
  agentId,
  onBack,
  onOpen,
}: {
  readonly agentId: string;
  readonly onBack: () => void;
  readonly onOpen: (id: string) => void;
}) {
  const service = useService(IAgentService),
    model = service.newChat(agentId),
    agent = service.agent(agentId);
  const choose = usePersistCallback(() => {
    void service.chooseChatDirectory(agentId);
  });
  const send = usePersistCallback(async () => {
    const id = await service.startChat(agentId, model.cwd);
    if (id) {
      onOpen(id);
    }
  });
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-11 items-center gap-2 px-3 ring-shadow-divider">
        <Button size="icon-xs" variant="ghost" aria-label="返回智能体" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <h1 className="text-label">与 {agent?.name ?? '智能体'} 对话</h1>
      </header>
      <div className="mx-auto flex w-full max-w-(--baton-conversation-width) flex-1 flex-col justify-center gap-4 px-5 pb-4">
        <Button variant="outline" onClick={choose} disabled={model.creating}>
          <FolderOpen />
          {model.cwd || '选择工作目录'}
        </Button>
        <DelegationComposer
          sessionKey={`agent-chat-new:${agentId}`}
          readOnly={model.creating || !model.cwd || Boolean(agent?.archivedAt)}
          onSubmit={send}
        />
        {model.error && (
          <p role="alert" className="text-caption text-destructive">
            {model.error}
          </p>
        )}
      </div>
    </div>
  );
});
