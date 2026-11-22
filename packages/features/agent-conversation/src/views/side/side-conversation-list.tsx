import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Alert, Button, Empty, Spinner } from '@batonai/ui/components';
import { GitFork, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';

interface SideConversationListProps {
  readonly conversationId: string;
  readonly creating: boolean;
  readonly error?: string;
  readonly onCreate: () => void;
  readonly onOpen: (id: string) => void;
  readonly onRetry: () => void;
}

export const SideConversationList = observer(function SideConversationList({
  conversationId,
  creating,
  error,
  onCreate,
  onOpen,
  onRetry,
}: SideConversationListProps) {
  const { ids, summaries } = useService(IAgentConversationService).list;
  const children = ids.flatMap((id) => {
    const row = summaries.get(id);
    return row?.side?.sourceConversationId === conversationId ? [row] : [];
  });
  const select = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.sideId;
    if (id) {
      onOpen(id);
    }
  });
  const archived = summaries.get(conversationId)?.archived === true;
  return (
    <section aria-label="旁支列表" className="grid gap-2">
      <div className="flex justify-end">
        <Button size="xs" variant="outline" onClick={onCreate} disabled={creating || archived}>
          {creating ? <Spinner size="sm" /> : <Plus aria-hidden="true" />}
          新建旁支
        </Button>
      </div>
      {error && (
        <Alert
          variant="destructive"
          title="无法创建旁支"
          action={
            <Button size="xs" variant="outline" onClick={onRetry}>
              重试
            </Button>
          }
          announce
        >
          {error}
        </Alert>
      )}
      {!children.length && !creating && <Empty title="暂无旁支对话" density="compact" />}
      {children.length > 0 && (
        <ul className="grid min-w-0 gap-1">
          {children.map((row) => (
            <li
              key={row.conversationId}
              className="min-w-0 [&>button]:w-full [&>button]:justify-start"
            >
              <Button size="sm" variant="ghost" data-side-id={row.conversationId} onClick={select}>
                <GitFork aria-hidden="true" />
                <span className="truncate">{conversationTitle(row.title)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});
