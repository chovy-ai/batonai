import { useService } from '@batonai/bedrock/di/react';
import { DelegationComposer } from '@batonai/delegation-base/views';
import { usePersistCallback } from '@batonai/ui';
import { Button, ConversationWelcome, TruncatedText } from '@batonai/ui/components';
import { FolderOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { useAgentChatComposerContext } from './use-agent-chat-composer-context';
export const AgentNewChatPage = observer(function AgentNewChatPage({
  agentId,
  onOpen,
}: {
  readonly agentId: string;
  readonly onOpen: (id: string) => void;
}) {
  const service = useService(IAgentService),
    model = service.newChat(agentId),
    agent = service.agent(agentId);
  const settings = useAgentChatComposerContext(agentId);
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
    <ConversationWelcome
      title={`与 ${agent?.name ?? '智能体'} 对话`}
      composer={
        <div className="grid min-w-0 justify-items-start gap-2 [&>*]:min-w-0 [&>*]:max-w-full">
          <Button variant="outline" size="sm" onClick={choose} disabled={model.creating}>
            <FolderOpen />
            <TruncatedText text={model.cwd || '选择工作目录'} focusable={false} />
          </Button>
          <div className="w-full">
            <DelegationComposer
              sessionKey={`agent-chat-new:${agentId}`}
              readOnly={model.creating || !model.cwd || Boolean(agent?.archivedAt)}
              onSubmit={send}
              context={settings}
            />
          </div>
          {model.error && (
            <p role="alert" className="text-caption text-destructive">
              {model.error}
            </p>
          )}
        </div>
      }
    />
  );
});
