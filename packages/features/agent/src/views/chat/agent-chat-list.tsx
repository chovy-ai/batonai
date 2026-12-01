import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, PageHeader } from '@batonai/ui/components';
import { ArrowLeft, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { AgentChatRow } from './agent-chat-row';
export const AgentChatList = observer(function AgentChatList({
  agentId,
  selectedId,
  onBack,
  onOpen,
  onNew,
}: {
  readonly agentId: string;
  readonly selectedId?: string;
  readonly onBack?: () => void;
  readonly onOpen?: (id: string) => void;
  readonly onNew?: () => void;
}) {
  const service = useService(IAgentService),
    model = service.chats(agentId);
  const toggle = usePersistCallback(() => service.showArchivedChats(agentId, !model.archived));
  const actions = (
    <div className="flex items-center gap-1">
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
          <Plus aria-hidden="true" />
          新对话
        </Button>
      )}
    </div>
  );
  return (
    <section className={onBack ? 'flex min-h-0 flex-1 flex-col' : 'grid gap-2'}>
      {onBack ? (
        <PageHeader
          title="对话"
          leading={
            <Button variant="ghost" size="icon-xs" aria-label="返回智能体" onClick={onBack}>
              <ArrowLeft aria-hidden="true" />
            </Button>
          }
          actions={actions}
        />
      ) : (
        <header className="flex items-center justify-between gap-2">
          <h2 className="text-task-body font-semibold">对话</h2>
          {actions}
        </header>
      )}
      <div
        className={
          onBack
            ? 'baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-2'
            : undefined
        }
      >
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
              <AgentChatRow
                key={id}
                agentId={agentId}
                sessionId={id}
                onOpen={onOpen}
                selected={id === selectedId}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
});
