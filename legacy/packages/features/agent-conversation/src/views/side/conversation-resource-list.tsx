import { useService } from '@batonai/bedrock/di/react';
import {
  SessionAttachment as ConversationAttachment,
  SessionImage as ConversationImage,
} from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Collapsible, EmptyState, Skeleton } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationFileChanges } from './conversation-file-changes';

interface ConversationResourceListProps {
  readonly conversationId: string;
  readonly filter?: 'changes';
}

export const ConversationResourceList = observer(function ConversationResourceList({
  conversationId,
  filter,
}: ConversationResourceListProps) {
  const t = useTranslator(conversationMessages);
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
      {empty && <EmptyState title={filter ? t('noFileChanges') : t('noConversationResources')} />}
      {resources?.error && (
        <div className="flex flex-wrap items-center gap-2">
          <span role="alert" className="text-caption text-destructive">
            {resources.error.message}
          </span>
          <Button size="xs" variant="outline" onClick={refresh}>
            {t('retryLoadResources')}
          </Button>
        </div>
      )}
      {files.size > 0 && (
        <section aria-label={t('attachmentsSection')} className="grid gap-1">
          <h3 className="text-label font-medium">{t('attachmentsSection')}</h3>
          {[...files].map(([id, file]) =>
            file.image ? (
              <Collapsible key={id} title={file.name} appearance="plain">
                <ConversationImage fileId={id} label={file.name} />
                <ConversationAttachment
                  sessionKey={`conversation:${conversationId}`}
                  fileId={id}
                  name={file.name}
                />
              </Collapsible>
            ) : (
              <ConversationAttachment
                key={id}
                sessionKey={`conversation:${conversationId}`}
                fileId={id}
                name={file.name}
              />
            ),
          )}
        </section>
      )}
      {paths.size > 0 && (
        <section aria-label={t('fileChangesSection')} className="grid gap-1">
          <h3 className="text-label font-medium">{t('fileChangesSection')}</h3>
          {[...paths].map((path) => (
            <ConversationFileChanges key={path} conversationId={conversationId} path={path} />
          ))}
        </section>
      )}
      {resources?.nextBefore && (
        <Button size="xs" variant="outline" disabled={resources.loading} onClick={more}>
          {t('loadEarlierResources')}
        </Button>
      )}
    </div>
  );
});
