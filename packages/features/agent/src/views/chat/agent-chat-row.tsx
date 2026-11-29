import { useService } from '@batonai/bedrock/di/react';
import { DelegationMark } from '@batonai/delegation-base/views';
import { usePersistCallback } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  Dialog,
  DropdownMenu,
  Input,
  type MenuEntry,
} from '@batonai/ui/components';
import { Ellipsis } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
export const AgentChatRow = observer(function AgentChatRow({
  agentId,
  sessionId,
  onOpen,
}: {
  readonly agentId: string;
  readonly sessionId: string;
  readonly onOpen?: (id: string) => void;
}) {
  const service = useService(IAgentService),
    row = service.chats(agentId).sessions.get(sessionId);
  const [renaming, setRenaming] = useState(false),
    [title, setTitle] = useState(''),
    [deleting, setDeleting] = useState(false);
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
      { id: 'rename', label: '重命名', onSelect: rename },
      { id: 'archive', label: row?.archived ? '取消归档' : '归档', onSelect: archive },
      { id: 'delete', label: '删除', variant: 'destructive', onSelect: askDelete },
    ],
    [row?.archived],
  );
  if (!row) {
    return null;
  }
  return (
    <div className="flex min-h-9 min-w-0 items-center gap-2 rounded-md px-2 hover:bg-hover">
      <Button size="sm" variant="ghost" onClick={open}>
        {row.title || '新对话'}
      </Button>
      <DelegationMark kind="agent" id={sessionId} />
      <DropdownMenu
        trigger={
          <Button size="icon-xs" variant="ghost" aria-label="对话操作">
            <Ellipsis />
          </Button>
        }
        items={items}
      />
      <Dialog
        title="重命名对话"
        open={renaming}
        onOpenChange={setRenaming}
        footer={
          <Button size="sm" onClick={save} disabled={!title.trim()}>
            保存
          </Button>
        }
      >
        <Input aria-label="对话标题" value={title} onChange={titleChange} />
      </Dialog>
      <AlertDialog
        title="删除对话"
        description="对话及其子任务将一并删除。"
        confirmLabel="删除"
        open={deleting}
        onOpenChange={setDeleting}
        onConfirm={remove}
      />
    </div>
  );
});
