import { useService } from '@batonai/bedrock/di/react';
import { DelegationMark } from '@batonai/delegation-base/views';
import { useCopyFeedback, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  ContextMenu,
  ConversationListItem,
  compactWorkdir,
  Dialog,
  DropdownMenu,
  formatConversationDraftPreview,
  Input,
  type MenuEntry,
  Spinner,
  setListArchiveWithFeedback,
} from '@batonai/ui/components';
import { Ellipsis } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
export const AgentChatRow = observer(function AgentChatRow({
  agentId,
  sessionId,
  selected,
  multiSelected,
  readOnly,
  onChangeSelectedArchive,
  onOpen,
  sidebar = false,
}: {
  readonly agentId: string;
  readonly sessionId: string;
  readonly selected?: boolean;
  readonly multiSelected: boolean;
  readonly readOnly: boolean;
  readonly onChangeSelectedArchive: (archived: boolean) => void;
  readonly sidebar?: boolean;
  readonly onOpen?: (id: string) => void;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService),
    row = service.chats(agentId).sessions.get(sessionId);
  const [renaming, setRenaming] = useState(false),
    [title, setTitle] = useState(''),
    [deleting, setDeleting] = useState(false),
    [menuOpen, setMenuOpen] = useState(false);
  const open = usePersistCallback(() => onOpen?.(sessionId));
  const rename = usePersistCallback(() => {
    setTitle(row?.title ?? '');
    setRenaming(true);
  });
  const titleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    setTitle(event.target.value),
  );
  const save = usePersistCallback(() => {
    service.renameChat(agentId, sessionId, title);
    setRenaming(false);
  });
  const archive = usePersistCallback(() =>
    setListArchiveWithFeedback(
      `agent-chat-archive:${agentId}`,
      [sessionId],
      !row?.archived,
      (id, next) => service.archiveChat(agentId, id, next),
    ),
  );
  const archiveSelection = usePersistCallback(() => onChangeSelectedArchive(!row?.archived));
  const askDelete = usePersistCallback(() => setDeleting(true));
  const remove = usePersistCallback(() => {
    service.deleteChat(agentId, sessionId);
    setDeleting(false);
  });
  const feedback = useCopyFeedback(sessionId, {
    copiedLabel: t('chatIdCopied'),
    errorLabel: t('chatIdCopyFailed'),
  });
  const items = useMemo<readonly MenuEntry[]>(() => {
    const copy: MenuEntry = { id: 'copy', label: t('chatCopyId'), onSelect: feedback.copy };
    if (readOnly) {
      return [{ id: 'read-only', type: 'label', label: t('chatReadOnly') }, copy];
    }
    return [
      { id: 'rename', label: t('chatRename'), onSelect: rename },
      copy,
      { id: 'archive', label: row?.archived ? t('chatRestore') : t('archive'), onSelect: archive },
      { id: 'delete', label: t('delete'), variant: 'destructive', onSelect: askDelete },
    ];
  }, [feedback.copy, readOnly, row?.archived, t]);
  const selectionItems = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'archive-selection',
        label: t(row?.archived ? 'chatRestoreSelection' : 'chatArchiveSelection'),
        onSelect: archiveSelection,
      },
    ],
    [row?.archived, t],
  );
  if (!row) {
    return null;
  }
  const agent = service.agent(agentId);
  const canSelect = sidebar && !readOnly;
  const displayTitle = row.title || t('chatNew');
  const draft =
    sidebar && !row.archived
      ? formatConversationDraftPreview(service.chatDraftPreview(agentId, sessionId))
      : undefined;
  const mark = <DelegationMark kind="agent" id={sessionId} />;
  const status =
    row.pendingInteractions > 0 ? (
      <span className="text-warning-foreground">{t('chatPending')}</span>
    ) : row.activeTurnId ? (
      <span className="inline-flex items-center gap-1 text-accent">
        <Spinner size="sm" />
        {t('chatWorking')}
      </span>
    ) : undefined;
  return (
    <>
      <ContextMenu
        items={multiSelected ? selectionItems : items}
        restoreFocusSelector='[data-slot="conversation-list-open"]'
      >
        <div className="min-w-0">
          <ConversationListItem
            title={displayTitle}
            selected={selected}
            conversationKey={canSelect ? sessionId : undefined}
            multiSelected={multiSelected}
            onSelect={open}
            onDoubleClickTitle={canSelect ? rename : undefined}
            projectName={sidebar ? agent?.name || t('agent') : undefined}
            summary={
              sidebar ? draft || row.lastMessagePreview || compactWorkdir(row.cwd) : undefined
            }
            draft={draft !== undefined}
            statusBadge={sidebar ? status : undefined}
            trailing={sidebar ? undefined : mark}
            provider={sidebar ? mark : undefined}
            muted={sidebar && row.archived}
            actionsVisible={menuOpen || !sidebar}
            actions={
              <DropdownMenu
                align="end"
                open={menuOpen}
                onOpenChange={setMenuOpen}
                trigger={
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t('chatActions', { title: displayTitle })}
                  >
                    <Ellipsis aria-hidden="true" />
                  </Button>
                }
                items={items}
              />
            }
          />
          <span role="status" className="sr-only">
            {feedback.announcement}
          </span>
        </div>
      </ContextMenu>
      <Dialog
        title={t('chatRenameTitle')}
        open={renaming}
        onOpenChange={setRenaming}
        footer={
          <Button size="sm" onClick={save} disabled={!title.trim()}>
            {t('save')}
          </Button>
        }
      >
        <Input aria-label={t('chatTitleLabel')} value={title} onChange={titleChange} />
      </Dialog>
      <AlertDialog
        title={t('chatDeleteTitle')}
        description={t('chatDeleteConfirm')}
        confirmLabel={t('delete')}
        open={deleting}
        onOpenChange={setDeleting}
        onConfirm={remove}
      />
    </>
  );
});
