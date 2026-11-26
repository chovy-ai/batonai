import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Spinner, toast } from '@batonai/ui/components';
import { Ellipsis, GitFork, Inbox, Layers, List, Pencil, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { archiveWithFeedback } from '../list/conversation-archive-feedback';

interface ConversationHeaderMenuProps {
  readonly conversationId: string;
  readonly onOpenConversation: (id: string) => void;
  readonly onStartRename: () => void;
  readonly onOpenTurnDirectory?: () => void;
}

export const ConversationHeaderMenu = observer(function ConversationHeaderMenu({
  conversationId,
  onOpenConversation,
  onStartRename,
  onOpenTurnDirectory,
}: ConversationHeaderMenuProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const [busy, setBusy] = useState(false);

  const hasTurns = Boolean(conversation?.orderedTurnIds.length);
  const canFork = summary?.status === 'idle' && hasTurns;
  const archived = summary?.archived === true;

  const fork = usePersistCallback(async () => {
    setBusy(true);
    try {
      const result = await service.forkConversation(conversationId);
      if ('error' in result) {
        toast.error(t('forkFailed'), { description: result.error.message });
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
    const entries: MenuEntry[] = [
      { id: 'label-current', type: 'label', label: t('currentThreadLabel') },
    ];
    if (hasTurns && onOpenTurnDirectory) {
      entries.push({
        id: 'turn-directory',
        label: t('turnDirectory'),
        icon: <List className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: onOpenTurnDirectory,
      });
    }
    if (canFork) {
      entries.push({
        id: 'fork',
        label: t('forkConversation'),
        icon: <GitFork className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: fork,
      });
    }
    if (canFork && !archived) {
      entries.push({
        id: 'compact',
        label: t('compactContext'),
        icon: <Layers className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        shortcut: '/compact',
        onSelect: compact,
      });
    }
    if (!archived) {
      entries.push({
        id: 'rename',
        label: t('renameConversation'),
        icon: <Pencil className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: onStartRename,
      });
    }
    if (entries.length > 1) {
      entries.push({ id: 'sep-archive', type: 'separator' });
    }
    entries.push({
      id: 'archive',
      label: archived ? t('restoreConversation') : t('archiveConversation'),
      icon: archived ? (
        <RotateCcw className="size-3.5 text-muted-foreground" aria-hidden="true" />
      ) : (
        <Inbox className="size-3.5 text-muted-foreground" aria-hidden="true" />
      ),
      onSelect: toggleArchive,
    });
    return entries;
  }, [archived, canFork, hasTurns, onOpenTurnDirectory, onStartRename, t]);

  if (!summary) {
    return null;
  }

  return (
    <DropdownMenu
      align="end"
      width="wide"
      items={items}
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('moreConversationActions')}
          disabled={busy}
          aria-busy={busy || undefined}
        >
          {busy ? <Spinner size="sm" /> : <Ellipsis aria-hidden="true" />}
        </Button>
      }
    />
  );
});
