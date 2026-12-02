import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Banner, Button } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

export const AgentChatStatus = observer(function AgentChatStatus({
  agentId,
  sessionId,
}: {
  readonly agentId: string;
  readonly sessionId?: string;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const chat = sessionId ? service.chats(agentId).sessions.get(sessionId) : undefined;
  const sync = sessionId ? service.chatSession(sessionId)?.sync : undefined;
  const retry = usePersistCallback(() => {
    if (sessionId) {
      service.retryChat(sessionId);
    }
  });
  return (
    <>
      {(agent?.archivedAt || chat?.archived) && (
        <Banner
          appearance="conversation"
          variant="neutral"
          title={t(agent?.archivedAt ? 'chatReadOnly' : 'chatArchivedReadOnly')}
        />
      )}
      {sync?.status === 'error' && (
        <Banner
          appearance="conversation"
          variant="destructive"
          title={t('chatSyncFailed')}
          description={sync.error.message}
          action={
            <Button variant="outline" size="xs" onClick={retry}>
              {t('retry')}
            </Button>
          }
        />
      )}
      {sync?.status === 'catching_up' && (
        <Banner appearance="conversation" variant="info" title={t('chatSyncing')} loading />
      )}
    </>
  );
});
