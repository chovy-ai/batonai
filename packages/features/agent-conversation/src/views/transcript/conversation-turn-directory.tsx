import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { CommandDialog, type CommandOption } from '@batonai/ui/components';
import { RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';
import {
  IAgentConversationService,
  type TurnNavigationQuery,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationTurnDirectoryProps {
  readonly conversationId: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onLocate: (index: number, turnId: string) => void;
}

const earlier = 'load-earlier';
const retry = 'retry';

export const ConversationTurnDirectory = observer(function ConversationTurnDirectory({
  conversationId,
  open,
  onOpenChange,
  onLocate,
}: ConversationTurnDirectoryProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [bounds, setBounds] = useState<{ start: number; end: number; hasEarlier: boolean }>();
  const intent = useRef(0);
  const relocating = useRef(false);
  const read = usePersistCallback(
    async (targetConversationId: string, query: TurnNavigationQuery = {}) => {
      const sequence = ++intent.current;
      setLoading(true);
      setError(undefined);
      const result = await service.readTurnNavigation(targetConversationId, query);
      if (sequence !== intent.current) {
        return;
      }
      setLoading(false);
      if (!result || 'error' in result) {
        setError(result && 'error' in result ? result.error.message : t('loadTurnDirectoryFailed'));
        return;
      }
      const { page } = result;
      const first = page.entries[0];
      const last = page.entries.at(-1);
      if (first && last) {
        setBounds({
          start: first.index,
          end: query.beforeIndex && bounds ? bounds.end : last.index,
          hasEarlier: page.hasEarlier,
        });
      }
    },
  );
  useEffect(() => {
    if (open) {
      void read(conversationId);
      return () => {
        ++intent.current;
      };
    }
    ++intent.current;
    setLoading(false);
  }, [open, conversationId]);
  const select = usePersistCallback((value: string) => {
    if (loading) {
      return;
    }
    if (value === earlier || value === retry) {
      void read(conversationId, bounds?.hasEarlier ? { beforeIndex: bounds.start } : {});
      return;
    }
    const entry = conversation?.navigationEntries.get(Number(value));
    if (entry) {
      relocating.current = true;
      onOpenChange(false);
      onLocate(entry.index, entry.turnId);
    }
  });
  const closeFocus = usePersistCallback((event: Event) => {
    if (relocating.current) {
      event.preventDefault();
      relocating.current = false;
    }
  });
  const options: CommandOption[] = [];
  if (bounds && conversation) {
    for (const entry of [...conversation.navigationEntries.values()].sort(
      (a, b) => a.index - b.index,
    )) {
      if (entry.index >= bounds.start && entry.index <= bounds.end) {
        options.push({
          value: String(entry.index),
          label: entry.preview || t('turnNumber', { index: entry.index }),
          shortcut: t('turnOrdinal', { index: entry.index }),
        });
      }
    }
  }
  if (error) {
    options.unshift({ value: retry, label: t('retryLoadDirectory'), description: error });
  } else if (bounds?.hasEarlier) {
    options.unshift({
      value: earlier,
      label: t('viewEarlierTurnRange', { last: bounds.start - 1 }),
      icon: <RefreshCw size={14} />,
    });
  }
  return (
    <CommandDialog
      appearance="conversation"
      density="compact"
      shortcutVariant="plain"
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={closeFocus}
      title={t('turnDirectory')}
      placeholder={t('searchTurnsPlaceholder')}
      emptyText={t('noMatchingTurns')}
      options={options}
      onSelect={select}
      closeOnSelect={false}
      shortcut={false}
      loading={loading}
    />
  );
});
