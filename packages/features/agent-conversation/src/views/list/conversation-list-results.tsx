import { useTranslator } from '@batonai/ui';
import { Button, ConversationListItem, EmptyState, Skeleton } from '@batonai/ui/components';
import { memo } from 'react';
import { conversationMessages } from '../i18n';
import type { FlatSessionEntry } from './conversation-list-entries';
import { ConversationListRow } from './conversation-list-row';

interface ConversationListResultsProps {
  readonly showLoading: boolean;
  readonly draft?: string;
  readonly empty: boolean;
  readonly filtered: boolean;
  readonly pinnedItems: readonly FlatSessionEntry[];
  readonly completedItems: readonly FlatSessionEntry[];
  readonly selectedId?: string;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab?: (id: string) => void;
  readonly onResumeDraft: () => void;
  readonly clearFilters: () => void;
  readonly onNewConversation: () => void;
  readonly selection: ReadonlySet<string>;
  readonly onChangeSelectedArchive: (archived: boolean) => void;
}

export const ConversationListResults = memo(function ConversationListResults({
  showLoading,
  draft,
  empty,
  filtered,
  pinnedItems,
  completedItems,
  selectedId,
  onOpen,
  onOpenInTab,
  onResumeDraft,
  clearFilters,
  onNewConversation,
  selection,
  onChangeSelectedArchive,
}: ConversationListResultsProps) {
  const t = useTranslator(conversationMessages);
  return (
    <div className="px-2 pb-1.5">
      {showLoading && (
        <div role="status" aria-label={t('loadingConversations')} className="grid gap-2 p-2">
          <Skeleton shape="row" />
          <Skeleton shape="row" />
          <Skeleton shape="row" />
        </div>
      )}
      {draft !== undefined && (
        <ConversationListItem
          title={draft || t('newConversation')}
          projectName={t('draft')}
          draft
          selected={!selectedId}
          onSelect={onResumeDraft}
        />
      )}
      {!showLoading && pinnedItems.length > 0 && (
        <h2 className="px-3 pt-2 pb-1 text-caption font-medium text-muted-foreground">
          {t('bucketPinned')}
        </h2>
      )}
      {!showLoading && (completedItems.length > 0 || pinnedItems.length > 0) && (
        <div className="flex flex-col gap-0.5">
          {[...pinnedItems, ...completedItems].map((item, index) => (
            <div key={item.id} className="min-w-0">
              {pinnedItems.length > 0 && index === pinnedItems.length && (
                <h2 className="px-3 pt-2 pb-1 text-caption font-medium text-muted-foreground">
                  {t('bucketActive')}
                </h2>
              )}
              <ConversationListRow
                conversationId={item.id}
                projectTitle={item.projectTitle}
                projectPath={item.projectPath}
                projectIconDataUrl={item.projectIconDataUrl}
                isDefaultProject={item.isDefaultProject}
                selected={item.id === selectedId}
                onOpen={onOpen}
                onOpenInTab={onOpenInTab}
                multiSelected={selection.has(item.id)}
                onChangeSelectedArchive={onChangeSelectedArchive}
              />
            </div>
          ))}
        </div>
      )}
      {empty && (
        <EmptyState
          title={filtered ? t('noMatchingConversations') : t('noConversationsYet')}
          action={
            filtered ? (
              <Button size="sm" variant="outline" onClick={clearFilters}>
                {t('clearFilters')}
              </Button>
            ) : (
              <Button size="sm" onClick={onNewConversation}>
                {t('newConversation')}
              </Button>
            )
          }
        />
      )}
    </div>
  );
});
