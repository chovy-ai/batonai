import { useService } from '@batonai/bedrock/di/react';
import { DelegationMark } from '@batonai/delegation-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  ContextMenu,
  ConversationListItem,
  compactWorkdir,
  Dialog,
  DropdownMenu,
  Input,
  type MenuEntry,
  Spinner,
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
  onOpen,
  sidebar = false,
}: {
  readonly agentId: string;
  readonly sessionId: string;
  readonly selected?: boolean;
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
  const archive = usePersistCallback(() => service.archiveChat(agentId, sessionId, !row?.archived));
  const askDelete = usePersistCallback(() => setDeleting(true));
  const remove = usePersistCallback(() => {
    service.deleteChat(agentId, sessionId);
    setDeleting(false);
  });
  const items = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'rename', label: t('chatRename'), onSelect: rename },
      { id: 'archive', label: row?.archived ? t('chatRestore') : t('archive'), onSelect: archive },
      { id: 'delete', label: t('delete'), variant: 'destructive', onSelect: askDelete },
    ],
    [row?.archived, t],
  );
  if (!row) {
    return null;
  }
  const agent = service.agent(agentId);
  const displayTitle = row.title || t('chatNew');
  const draft = sidebar && !row.archived ? service.chatDraftPreview(agentId, sessionId) : undefined;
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
      <ContextMenu items={items}>
        <div className="min-w-0">
          <ConversationListItem
            title={displayTitle}
            selected={selected}
            onSelect={open}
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
