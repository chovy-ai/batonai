import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Collapsible, EmptyState, Skeleton } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationAttachment } from '../transcript/conversation-attachment';
import { ConversationImage } from '../transcript/conversation-image';
import { ConversationFileChanges } from './conversation-file-changes';

interface ConversationResourceListProps {
  readonly conversationId: string;
  readonly filter?: 'changes';
}

export const ConversationResourceList = observer(function ConversationResourceList({
  conversationId,
  filter,
}: ConversationResourceListProps) {
  const service = useService(IAgentConversationService);
  const resources = service.resources(conversationId);
  const files = new Map<string, { name: string; image: boolean }>();
  const paths = new Set<string>();
  for (const entry of resources?.entries ?? []) {
    if (entry.kind === 'file' && !filter) {
      const { fileId, name, mimeType } = entry.file;
      if (!files.has(fileId)) {
        files.set(fileId, { name, image: mimeType.startsWith('image/') });
      }
    } else if (entry.kind === 'change') {
      paths.add(entry.change.path);
    }
  }
  const more = usePersistCallback(() => service.loadResources(conversationId, true));
  const refresh = usePersistCallback(() => service.loadResources(conversationId));
  const empty = !resources?.loading && !resources?.error && !files.size && !paths.size;
  return (
    <div className="grid gap-3">
      {resources?.loading && !files.size && !paths.size && <Skeleton shape="block" />}
      {empty && <EmptyState title={filter ? '暂无文件变更' : '暂无会话资源'} />}
      {resources?.error && (
        <div className="flex flex-wrap items-center gap-2">
          <span role="alert" className="text-caption text-destructive">
            {resources.error.message}
          </span>
          <Button size="xs" variant="outline" onClick={refresh}>
            重试加载资源
          </Button>
        </div>
      )}
      {files.size > 0 && (
        <section aria-label="附件" className="grid gap-1">
          <h3 className="text-label font-medium">附件</h3>
          {[...files].map(([id, file]) =>
            file.image ? (
              <Collapsible key={id} title={file.name} appearance="plain">
                <ConversationImage fileId={id} label={file.name} />
                <ConversationAttachment
                  conversationId={conversationId}
                  fileId={id}
                  name={file.name}
                />
              </Collapsible>
            ) : (
              <ConversationAttachment
                key={id}
                conversationId={conversationId}
                fileId={id}
                name={file.name}
              />
            ),
          )}
        </section>
      )}
      {paths.size > 0 && (
        <section aria-label="文件改动" className="grid gap-1">
          <h3 className="text-label font-medium">文件改动</h3>
          {[...paths].map((path) => (
            <ConversationFileChanges key={path} conversationId={conversationId} path={path} />
          ))}
        </section>
      )}
      {resources?.nextBefore && (
        <Button size="xs" variant="outline" disabled={resources.loading} onClick={more}>
          加载较早的资源
        </Button>
      )}
    </div>
  );
});
