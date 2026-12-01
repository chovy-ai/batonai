import { useService } from '@batonai/bedrock/di/react';
import { useConversationListNavigation, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationArchivedSection,
  ConversationListItem,
  EmptyState,
  Skeleton,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { type IAgentChatListModel, IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentChatListHeader } from './agent-chat-list-header';
import { AgentChatRow } from './agent-chat-row';

function collectAgentChats(
  model: IAgentChatListModel,
  search: string,
  groupWorking: boolean,
  fallbackTitle: string,
) {
  const active: string[] = [];
  const working: string[] = [];
  for (const id of model.ids) {
    const row = model.sessions.get(id);
    if (
      !row ||
      (search &&
        ![row.title || fallbackTitle, row.lastMessagePreview, row.cwd].some((value) =>
          value.toLocaleLowerCase().includes(search),
        ))
    ) {
      continue;
    }
    const inProgress =
      groupWorking && !model.archived && (row.activeTurnId || row.pendingInteractions > 0);
    (inProgress ? working : active).push(id);
  }
  return { active, working };
}

export const AgentChatList = observer(function AgentChatList({
  agentId,
  selectedId,
  onBack,
  onOpen,
  onNew,
  onResumeDraft,
}: {
  readonly agentId: string;
  readonly selectedId?: string;
  readonly onBack?: () => void;
  readonly onOpen?: (id: string) => void;
  readonly onNew?: () => void;
  readonly onResumeDraft?: () => void;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.chats(agentId);
  const [query, setQuery] = useState('');
  const [workingOpen, setWorkingOpen] = useState(true);
  const clearSearch = usePersistCallback(() => setQuery(''));
  const toggleArchive = usePersistCallback(() =>
    service.showArchivedChats(agentId, !model.archived),
  );
  const handleKeyDown = useConversationListNavigation(setQuery);
  const search = query.trim().toLocaleLowerCase();
  const cannotCreate = Boolean(service.agent(agentId)?.archivedAt);
  const draft =
    onResumeDraft && !search && !model.archived ? service.chatDraftPreview(agentId) : undefined;
  const { active, working } = collectAgentChats(model, search, Boolean(onBack), t('chatNew'));
  const renderRow = (id: string) => (
    <AgentChatRow
      key={id}
      agentId={agentId}
      sessionId={id}
      onOpen={onOpen}
      selected={id === selectedId}
      sidebar={Boolean(onBack)}
    />
  );
  const archiveButton = (
    <Button size="xs" variant="ghost" onClick={toggleArchive}>
      {model.archived ? t('chatCurrent') : t('chatArchived')}
    </Button>
  );
  const loading = model.status === 'loading' && !model.ids.length;
  const empty =
    model.status === 'ready' && !active.length && !working.length && draft === undefined;

  return (
    <section
      aria-label={t('chatList')}
      className={onBack ? 'flex size-full min-h-0 min-w-0 flex-col bg-background' : 'grid gap-2'}
      onKeyDown={handleKeyDown}
    >
      <AgentChatListHeader
        query={query}
        onQueryChange={setQuery}
        onBack={onBack}
        onNew={onNew}
        archiveButton={archiveButton}
        cannotCreate={cannotCreate}
      />
      <div
        className={
          onBack
            ? 'baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-1.5'
            : undefined
        }
      >
        {model.error && (
          <p role="alert" className="px-2 py-1 text-caption text-destructive">
            {model.error}
          </p>
        )}
        {loading && (
          <div role="status" aria-label={t('chatLoading')} className="grid gap-2 p-2">
            <Skeleton shape="row" />
            <Skeleton shape="row" />
            <Skeleton shape="row" />
          </div>
        )}
        {empty && (
          <EmptyState
            title={
              search ? t('chatNoMatches') : model.archived ? t('chatArchivedEmpty') : t('chatEmpty')
            }
            action={
              search ? (
                <Button size="sm" variant="outline" onClick={clearSearch}>
                  {t('chatClearSearch')}
                </Button>
              ) : onBack && onNew && !cannotCreate && !model.archived ? (
                <Button size="sm" onClick={onNew}>
                  {t('chatNew')}
                </Button>
              ) : undefined
            }
          />
        )}
        <div className="grid gap-0.5">
          {draft !== undefined && onResumeDraft && (
            <ConversationListItem
              title={draft || t('chatNew')}
              projectName={t('chatDraft')}
              draft
              selected={!selectedId}
              onSelect={onResumeDraft}
            />
          )}
          {active.map(renderRow)}
        </div>
        {working.length > 0 && (
          <ConversationArchivedSection
            label={t('chatWorking')}
            count={working.length}
            open={workingOpen}
            onOpenChange={setWorkingOpen}
            emphasized
          >
            {working.map(renderRow)}
          </ConversationArchivedSection>
        )}
      </div>
    </section>
  );
});
