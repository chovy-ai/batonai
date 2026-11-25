import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  Banner,
  Button,
  Dialog,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Spinner,
  VirtualList,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationImportRow } from './conversation-import-row';

interface ConversationImportDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onOpenConversation: (id: string) => void;
}

const providers = [
  { value: 'codex', label: 'Codex' },
  { value: 'claude', label: 'Claude Code' },
] as const;
const useSourceDirectory = 'source-directory';
const estimateCandidateHeight = () => 68;

export const ConversationImportDialog = observer(function ConversationImportDialog({
  open,
  onOpenChange,
  onOpenConversation,
}: ConversationImportDialogProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const state = service.nativeHistory;
  const projects = service.list.projects;
  const [query, setQuery] = useState('');
  const [project, setProject] = useState(useSourceDirectory);
  const search = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    setQuery(event.target.value),
  );
  const chooseProvider = usePersistCallback((provider: string) => {
    if (provider === 'codex' || provider === 'claude') {
      service.selectHistoryProvider(provider);
      setQuery('');
    }
  });
  const retry = usePersistCallback(() => service.loadNativeHistory());
  const more = usePersistCallback(() => service.loadNativeHistory(true));
  const cancel = usePersistCallback(() => service.cancelHistoryImport());
  const start = usePersistCallback(
    () => void service.importHistory(project === useSourceDirectory ? '' : project),
  );
  const openConversation = usePersistCallback((id: string) => {
    onOpenChange(false);
    onOpenConversation(id);
  });
  const choices = useMemo(
    () => [
      { value: useSourceDirectory, label: t('groupBySourceDirectory') },
      ...projects.map(({ id, title }) => ({ value: id, label: title || t('unassignedProject') })),
    ],
    [projects, t],
  );
  const keyword = query.trim().toLowerCase();
  const { candidates, outcomes } = state;
  const matched = useMemo(
    () =>
      keyword
        ? candidates.filter(
            ({ title, cwd }) =>
              title.toLowerCase().includes(keyword) || cwd.toLowerCase().includes(keyword),
          )
        : candidates,
    [candidates, keyword],
  );
  const itemKey = useMemo(() => (index: number) => matched[index]?.sourceId ?? index, [matched]);
  const renderCandidate = useMemo(
    () => (index: number) => {
      const sourceId = matched[index]?.sourceId;
      return sourceId ? (
        <ConversationImportRow sourceId={sourceId} onOpen={openConversation} />
      ) : null;
    },
    [matched],
  );
  const imported = useMemo(
    () => outcomes.filter(({ status }) => status === 'imported').length,
    [outcomes],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('importDialogTitle')}
      description={t('importDialogDescription')}
      width="wide"
      busy={state.importing}
      footer={
        state.importing ? (
          <>
            <Button variant="outline" onClick={cancel}>
              {t('cancelImport')}
            </Button>
            <Button disabled aria-busy>
              <Spinner size="sm" />
              {t('importing')}
            </Button>
          </>
        ) : (
          <Button disabled={state.selected.size === 0} onClick={start}>
            {t('importSelected', { count: state.selected.size })}
          </Button>
        )
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Select
          aria-label={t('historySource')}
          options={providers}
          value={state.provider}
          onValueChange={chooseProvider}
          disabled={state.importing}
        />
        <Select
          aria-label={t('importToProject')}
          options={choices}
          value={project}
          onValueChange={setProject}
          disabled={state.importing}
        />
      </div>
      <Input
        aria-label={t('filterHistoryConversations')}
        placeholder={t('filterHistoryPlaceholder')}
        value={query}
        onChange={search}
      />
      {state.loading && state.candidates.length === 0 && <Skeleton shape="block" />}
      {state.error && (
        <Banner
          variant="destructive"
          title={t('importReadFailed')}
          description={state.error.message}
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              {t('retryRead')}
            </Button>
          }
        />
      )}
      {state.cancelled && <Alert variant="info" title={t('importCancelledNotice')} />}
      {imported > 0 && (
        <Alert variant="success" title={t('importedCountNotice', { count: imported })} />
      )}
      {!state.loading && !state.error && matched.length === 0 && (
        <EmptyState title={t('noMatchingLocalHistory')} />
      )}
      {matched.length > 0 && (
        <div className="h-72 shrink-0">
          <VirtualList
            key={`${state.provider}:${keyword}`}
            label={t('importableHistoryList')}
            count={matched.length}
            getItemKey={itemKey}
            renderItem={renderCandidate}
            estimateSize={estimateCandidateHeight}
            dynamicHeight
          />
        </div>
      )}
      {state.nextCursor && (
        <Button
          size="xs"
          variant="outline"
          disabled={state.loading || state.importing}
          onClick={more}
        >
          {t('loadMoreHistory')}
        </Button>
      )}
    </Dialog>
  );
});
