import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Alert, Button, Empty, PathText, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationFileChanges } from './conversation-file-changes';
import { ConversationResourcePicker } from './conversation-resource-picker';

export const ConversationChangesView = observer(function ConversationChangesView({
  conversationId,
  path,
}: {
  readonly conversationId: string;
  readonly path?: string;
}) {
  const service = useService(IAgentConversationService);
  const resources = service.resources(conversationId);
  const first = resources?.entries.find((entry) => entry.kind === 'change');
  const chosen = path ?? (first?.kind === 'change' ? first.change.path : undefined);
  const retry = usePersistCallback(() => service.loadResources(conversationId));
  return (
    <section className="grid min-w-0 gap-2" aria-label="会话变更">
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          {chosen && <PathText value={chosen} copyable={false} />}
        </div>
        <ConversationResourcePicker
          conversationId={conversationId}
          changesOnly
          selectedPath={chosen}
        />
      </div>
      {resources?.error && (
        <Alert
          variant="destructive"
          title="无法加载文件变更"
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              重试
            </Button>
          }
        >
          {resources.error.message}
        </Alert>
      )}
      {!chosen && resources?.loading && <Spinner size="sm" aria-label="正在读取变更" />}
      {!chosen && !resources?.loading && !resources?.error && (
        <Empty title="暂无文件变更" density="compact" />
      )}
      {resources?.incomplete && (
        <Alert variant="info" title="变更记录可能不完整">
          当前只显示已记录的文件变更。
        </Alert>
      )}
      {chosen && (
        <ConversationFileChanges
          key={chosen}
          conversationId={conversationId}
          path={chosen}
          expanded
        />
      )}
    </section>
  );
});
