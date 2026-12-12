import { useService } from '@batonai/bedrock/di/react';
import { useConversationListSelection, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationArchivedSection,
  ConversationListItem,
  ConversationListSelection,
  EmptyState,
  formatConversationDraftPreview,
  Skeleton,
  setListArchiveWithFeedback,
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

function emptyMessageKey(search: string, archived: boolean) {
  return search ? 'chatNoMatches' : archived ? 'chatArchivedEmpty' : 'chatEmpty';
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
  const [workingSearchOpen, setWorkingSearchOpen] = useState(true);
  const changeQuery = usePersistCallback((value: string) => {
    setQuery(value);
    setWorkingSearchOpen(true);
  });
  const clearSearch = usePersistCallback(() => changeQuery(''));
  const toggleArchive = usePersistCallback(() =>
    service.showArchivedChats(agentId, !model.archived),
  );
  const selection = useConversationListSelection(changeQuery);
  const search = query.trim().toLocaleLowerCase();
  const changeWorkingOpen = usePersistCallback((open: boolean) =>
    search ? setWorkingSearchOpen(open) : setWorkingOpen(open),
  );
  const readOnly = Boolean(service.agent(agentId)?.archivedAt);
  const draft =
    onResumeDraft && !readOnly && !search && !model.archived
      ? formatConversationDraftPreview(service.chatDraftPreview(agentId))
      : undefined;
  const changeSelectedArchive = usePersistCallback((archived: boolean) => {
    const keys = [...selection.selected].filter(
      (id) => !readOnly && model.sessions.get(id)?.archived === !archived,
    );
    selection.clear();
    void setListArchiveWithFeedback(`agent-chat-archive:${agentId}`, keys, archived, (id, next) =>
      service.archiveChat(agentId, id, next),
    );
  });
  const { active, working } = collectAgentChats(model, search, Boolean(onBack), t('chatNew'));
  const renderRow = (id: string) => (
    <AgentChatRow
      key={id}
      agentId={agentId}
      sessionId={id}
      onOpen={onOpen}
      selected={id === selectedId}
      readOnly={readOnly}
      multiSelected={selection.selected.has(id)}
      onChangeSelectedArchive={changeSelectedArchive}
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
  const emptyTitle = t(emptyMessageKey(search, model.archived));
  const emptyAction = search ? (
    <Button size="sm" variant="outline" onClick={clearSearch}>
      {t('chatClearSearch')}
    </Button>
  ) : onBack && onNew && !readOnly && !model.archived ? (
    <Button size="sm" onClick={onNew}>
      {t('chatNew')}
    </Button>
  ) : undefined;

  return (
    <section
      aria-label={t('chatList')}
      className={onBack ? 'flex size-full min-h-0 min-w-0 flex-col bg-background' : 'grid gap-2'}
      ref={selection.ref}
      onClickCapture={selection.onClickCapture}
      onKeyDown={selection.onKeyDown}
    >
      <AgentChatListHeader
        query={query}
        onQueryChange={changeQuery}
        onBack={onBack}
        onNew={onNew}
        archiveButton={archiveButton}
        cannotCreate={readOnly}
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
        {empty && <EmptyState title={emptyTitle} action={emptyAction} />}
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
            open={search ? workingSearchOpen : workingOpen}
            onOpenChange={changeWorkingOpen}
            emphasized
          >
            {working.map(renderRow)}
          </ConversationArchivedSection>
        )}
      </div>
      <ConversationListSelection
        count={readOnly ? 0 : selection.selected.size}
        active={!model.archived}
        archived={model.archived}
        onClear={selection.clear}
        onChangeArchive={changeSelectedArchive}
      />
    </section>
  );
});
