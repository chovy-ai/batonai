import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationSidebarRow, type ConversationSidebarRowLabels } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IConversationListService } from '../conversation-list/conversation-list.interface';

export interface ConversationSidebarRowsProps {
  readonly items: IConversationListService['model']['conversations'];
  readonly rowLabels: ConversationSidebarRowLabels;
  readonly onSelectConversation: (conversationId: string) => void;
}

export const ConversationSidebarRows = observer(function ConversationSidebarRows({
  items,
  rowLabels,
  onSelectConversation,
}: ConversationSidebarRowsProps) {
  const list = useService(IConversationListService);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [editingValue, setEditingValue] = useState('');

  const handleStartRename = usePersistCallback((conversationId: string) => {
    const target = list.model.conversations.find((item) => item.conversationId === conversationId);
    setEditingId(conversationId);
    setEditingValue(target?.title ?? '');
  });

  const handleCommitRename = usePersistCallback((conversationId: string) => {
    const next = editingValue.trim();
    setEditingId(undefined);
    if (next) {
      void list.rename(conversationId, next);
    }
  });

  const handleCancelRename = usePersistCallback(() => setEditingId(undefined));
  const handleTogglePin = usePersistCallback((id: string, pinned: boolean) => {
    void list.pin(id, pinned);
  });
  const handleToggleArchive = usePersistCallback((id: string, archived: boolean) => {
    void (archived ? list.archive(id) : list.restore(id));
  });
  const handleRemove = usePersistCallback((id: string) => {
    void list.remove(id);
  });

  return (
    <>
      {items.map((item) => (
        <ConversationSidebarRow
          key={item.conversationId}
          id={item.conversationId}
          title={item.title}
          preview={item.lastMessagePreview}
          status={list.statusOf(item)}
          active={list.model.activeConversationId === item.conversationId}
          pinned={item.pinned}
          archived={item.archived}
          editing={editingId === item.conversationId}
          editingValue={editingValue}
          labels={rowLabels}
          onSelect={onSelectConversation}
          onStartRename={handleStartRename}
          onChangeRename={setEditingValue}
          onCommitRename={handleCommitRename}
          onCancelRename={handleCancelRename}
          onTogglePin={handleTogglePin}
          onToggleArchive={handleToggleArchive}
          onRemove={handleRemove}
        />
      ))}
    </>
  );
});
