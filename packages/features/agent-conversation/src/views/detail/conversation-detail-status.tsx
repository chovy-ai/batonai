import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Banner, Button, ConversationStreamState } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

export const ConversationDetailStatus = observer(function ConversationDetailStatus({
  conversationId,
}: {
  readonly conversationId: string;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const session = service.session(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const sync = session?.sync;
  const retry = usePersistCallback(() => service.retry(conversationId));
  return (
    <>
      {summary?.archived && (
        <Banner
          appearance="conversation"
          variant="neutral"
          title={t('conversationArchivedBanner')}
          meta={t('archivedComposerDisabled')}
        />
      )}
      {sync?.status === 'error' && (
        <Banner
          appearance="conversation"
          variant="destructive"
          title={t('syncFailedTitle')}
          description={sync.error.message}
          action={
            <Button variant="outline" size="xs" onClick={retry}>
              <span>{t('retry')}</span>
            </Button>
          }
        />
      )}
      {sync?.status === 'catching_up' && (
        <Banner
          appearance="conversation"
          variant="info"
          title={t('syncingConversation')}
          meta={t('replayingMissedSequence')}
          loading
        />
      )}
      {(!sync || sync.status === 'loading') && (
        <div className="mx-auto w-full max-w-(--baton-reading-width) px-5 py-6">
          <ConversationStreamState state="loading" title={t('loadingConversation')} />
        </div>
      )}
    </>
  );
});
