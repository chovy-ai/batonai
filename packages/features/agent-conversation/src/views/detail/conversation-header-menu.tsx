import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Spinner, toast } from '@batonai/ui/components';
import { Ellipsis, GitFork, Inbox, Layers, Pencil, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { archiveWithFeedback } from '../list/conversation-archive-feedback';

interface ConversationHeaderMenuProps {
  readonly conversationId: string;
  readonly onOpenConversation: (id: string) => void;
  readonly onStartRename: () => void;
}

export const ConversationHeaderMenu = observer(function ConversationHeaderMenu({
  conversationId,
  onOpenConversation,
  onStartRename,
}: ConversationHeaderMenuProps) {
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const [busy, setBusy] = useState(false);

  const canFork = summary?.status === 'idle' && Boolean(conversation?.orderedTurnIds.length);
  const archived = summary?.archived === true;

  const fork = usePersistCallback(async () => {
    setBusy(true);
    try {
      const result = await service.forkConversation(conversationId);
      if ('error' in result) {
        toast.error('无法分叉对话', { description: result.error.message });
      } else {
        onOpenConversation(result.id);
      }
    } finally {
      setBusy(false);
    }
  });

  const compact = usePersistCallback(async () => {
    setBusy(true);
    try {
      await service.compact(conversationId);
    } finally {
      setBusy(false);
    }
  });

  const toggleArchive = usePersistCallback(async () => {
    setBusy(true);
    try {
      await archiveWithFeedback(service, conversationId, !archived);
    } finally {
      setBusy(false);
    }
  });

  const items = useMemo<MenuEntry[]>(() => {
    const entries: MenuEntry[] = [];
    if (canFork) {
      entries.push({
        id: 'fork',
        label: '分叉对话',
        icon: <GitFork className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: fork,
      });
    }
    if (canFork && !archived) {
      entries.push({
        id: 'compact',
        label: '压缩上下文',
        icon: <Layers className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: compact,
      });
    }
    if (!archived) {
      entries.push({
        id: 'rename',
        label: '重命名对话',
        icon: <Pencil className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: onStartRename,
      });
    }
    if (entries.length > 0) {
      entries.push({ id: 'sep-archive', type: 'separator' });
    }
    entries.push({
      id: 'archive',
      label: archived ? '恢复对话' : '归档对话',
      icon: archived ? (
        <RotateCcw className="size-3.5 text-muted-foreground" aria-hidden="true" />
      ) : (
        <Inbox className="size-3.5 text-muted-foreground" aria-hidden="true" />
      ),
      onSelect: toggleArchive,
    });
    return entries;
  }, [archived, canFork, onStartRename]);

  if (!summary) {
    return null;
  }

  return (
    <DropdownMenu
      align="end"
      width="compact"
      items={items}
      trigger={
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="更多对话操作"
          disabled={busy}
          aria-busy={busy || undefined}
        >
          {busy ? <Spinner size="sm" /> : <Ellipsis aria-hidden="true" />}
        </Button>
      }
    />
  );
});
