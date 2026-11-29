import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { AgentChatRow } from './agent-chat-row';
export const AgentChatList = observer(function AgentChatList({
  agentId,
  onOpen,
  onNew,
}: {
  readonly agentId: string;
  readonly onOpen?: (id: string) => void;
  readonly onNew?: () => void;
}) {
  const service = useService(IAgentService),
    model = service.chats(agentId);
  const toggle = usePersistCallback(() => service.showArchivedChats(agentId, !model.archived));
  return (
    <section className="grid gap-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-task-body font-semibold">对话</h2>
        <div className="flex gap-2">
          <Button size="xs" variant="ghost" onClick={toggle}>
            {model.archived ? '当前对话' : '归档'}
          </Button>
          {onNew && (
            <Button
              size="section-action-wide"
              variant="subtle"
              onClick={onNew}
              disabled={Boolean(service.agent(agentId)?.archivedAt)}
            >
              <Plus />
              新对话
            </Button>
          )}
        </div>
      </header>
      {model.error && (
        <p role="alert" className="text-caption text-destructive">
          {model.error}
        </p>
      )}
      {model.status === 'loading' && !model.ids.length ? (
        <p className="text-caption text-muted-foreground">加载对话…</p>
      ) : !model.ids.length ? (
        <p className="text-caption text-muted-foreground">还没有对话</p>
      ) : (
        <div className="grid">
          {model.ids.map((id) => (
            <AgentChatRow key={id} agentId={agentId} sessionId={id} onOpen={onOpen} />
          ))}
        </div>
      )}
    </section>
  );
});
