import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationArchivedSection } from '@batonai/ui/components';
import { memo, useState } from 'react';
import { conversationMessages } from '../i18n';
import type { FlatSessionEntry } from './conversation-list-entries';
import { ConversationListRow } from './conversation-list-row';

const ARCHIVED_PAGE_SIZE = 25;

interface ConversationListBucketsProps {
  readonly kind: 'working' | 'archived';
  readonly items: readonly FlatSessionEntry[];
  readonly open: boolean;
  readonly selectedId?: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab?: (id: string) => void;
  readonly selection: ReadonlySet<string>;
  readonly onChangeSelectedArchive: (archived: boolean) => void;
}

export const ConversationListBuckets = memo(function ConversationListBuckets({
  kind,
  items,
  open,
  selectedId,
  onOpenChange,
  onOpen,
  onOpenInTab,
  selection,
  onChangeSelectedArchive,
}: ConversationListBucketsProps) {
  const t = useTranslator(conversationMessages);
  const [archivedLimit, setArchivedLimit] = useState(ARCHIVED_PAGE_SIZE);
  const showMoreArchived = usePersistCallback(() => {
    setArchivedLimit((current) => current + ARCHIVED_PAGE_SIZE);
  });

  if (items.length === 0) {
    return null;
  }

  const isArchived = kind === 'archived';
  const visibleItems = isArchived ? items.slice(0, archivedLimit) : items;
  const remainingArchived = isArchived ? items.length - visibleItems.length : 0;
  const nextBatchCount = Math.min(ARCHIVED_PAGE_SIZE, remainingArchived);

  return (
    <ConversationArchivedSection
      label={isArchived ? t('bucketArchived') : t('bucketWorking')}
      count={items.length}
      open={open}
      onOpenChange={onOpenChange}
      emphasized={!isArchived}
      docked={isArchived}
      loadMoreLabel={
        remainingArchived > 0 ? t('showMoreArchived', { count: nextBatchCount }) : undefined
      }
      onLoadMore={isArchived ? showMoreArchived : undefined}
    >
      {visibleItems.map((item) => (
        <ConversationListRow
          key={item.id}
          conversationId={item.id}
          projectTitle={item.projectTitle}
          projectPath={item.projectPath}
          projectIconDataUrl={item.projectIconDataUrl}
          isDefaultProject={item.isDefaultProject}
          selected={item.id === selectedId}
          muted={isArchived}
          onOpen={onOpen}
          onOpenInTab={onOpenInTab}
          multiSelected={selection.has(item.id)}
          onChangeSelectedArchive={onChangeSelectedArchive}
        />
      ))}
    </ConversationArchivedSection>
  );
});
