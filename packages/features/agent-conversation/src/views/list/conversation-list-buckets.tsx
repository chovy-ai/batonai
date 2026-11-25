import { useTranslator } from '@batonai/ui';
import { ConversationArchivedSection } from '@batonai/ui/components';
import { memo } from 'react';
import { conversationMessages } from '../i18n';
import type { FlatSessionEntry } from './conversation-list-entries';
import { ConversationListRow } from './conversation-list-row';

interface ConversationListBucketsProps {
  readonly workingItems: readonly FlatSessionEntry[];
  readonly archivedItems: readonly FlatSessionEntry[];
  readonly workingOpen: boolean;
  readonly archivedOpen: boolean;
  readonly selectedId?: string;
  readonly onWorkingOpenChange: (open: boolean) => void;
  readonly onArchivedOpenChange: (open: boolean) => void;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab?: (id: string) => void;
}

export const ConversationListBuckets = memo(function ConversationListBuckets({
  workingItems,
  archivedItems,
  workingOpen,
  archivedOpen,
  selectedId,
  onWorkingOpenChange,
  onArchivedOpenChange,
  onOpen,
  onOpenInTab,
}: ConversationListBucketsProps) {
  const t = useTranslator(conversationMessages);
  return (
    <>
      {workingItems.length > 0 && (
        <ConversationArchivedSection
          label={t('bucketWorking')}
          count={workingItems.length}
          open={workingOpen}
          onOpenChange={onWorkingOpenChange}
          emphasized
        >
          {workingItems.map((item) => (
            <ConversationListRow
              key={item.id}
              conversationId={item.id}
              projectTitle={item.projectTitle}
              projectPath={item.projectPath}
              projectIconDataUrl={item.projectIconDataUrl}
              isDefaultProject={item.isDefaultProject}
              selected={item.id === selectedId}
              onOpen={onOpen}
              onOpenInTab={onOpenInTab}
            />
          ))}
        </ConversationArchivedSection>
      )}
      {archivedItems.length > 0 && (
        <ConversationArchivedSection
          label={t('bucketArchived')}
          count={archivedItems.length}
          open={archivedOpen}
          onOpenChange={onArchivedOpenChange}
        >
          {archivedItems.map((item) => (
            <ConversationListRow
              key={item.id}
              conversationId={item.id}
              projectTitle={item.projectTitle}
              projectPath={item.projectPath}
              projectIconDataUrl={item.projectIconDataUrl}
              isDefaultProject={item.isDefaultProject}
              selected={item.id === selectedId}
              muted
              onOpen={onOpen}
              onOpenInTab={onOpenInTab}
            />
          ))}
        </ConversationArchivedSection>
      )}
    </>
  );
});
