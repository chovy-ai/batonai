import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, CommandDialog, type CommandOption } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useRef, useState } from 'react';
import {
  IAgentConversationService,
  type TurnNavigationQuery,
} from '../../agent-conversation/agent-conversation.interface';

interface ConversationTurnDirectoryProps {
  readonly conversationId: string;
  readonly onLocate: (index: number, turnId: string) => void;
}

const earlier = 'load-earlier';
const retry = 'retry';

export const ConversationTurnDirectory = observer(function ConversationTurnDirectory({
  conversationId,
  onLocate,
}: ConversationTurnDirectoryProps) {
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [bounds, setBounds] = useState<{ start: number; end: number; hasEarlier: boolean }>();
  const intent = useRef(0);
  const relocating = useRef(false);
  const read = usePersistCallback(async (query: TurnNavigationQuery = {}) => {
    const sequence = ++intent.current;
    setLoading(true);
    setError(undefined);
    const result = await service.readTurnNavigation(conversationId, query);
    if (sequence !== intent.current) {
      return;
    }
    setLoading(false);
    if (!result || 'error' in result) {
      setError(result && 'error' in result ? result.error.message : '无法加载回合目录');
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
  });
  const changeOpen = usePersistCallback((next: boolean) => {
    setOpen(next);
    if (next) {
      void read();
    } else {
      ++intent.current;
      setLoading(false);
    }
  });
  const select = usePersistCallback((value: string) => {
    if (loading) {
      return;
    }
    if (value === earlier || value === retry) {
      void read(bounds?.hasEarlier ? { beforeIndex: bounds.start } : {});
      return;
    }
    const entry = conversation?.navigationEntries.get(Number(value));
    if (entry) {
      relocating.current = true;
      changeOpen(false);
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
          label: entry.preview || `回合 ${entry.index}`,
          description: `第 ${entry.index} 回合`,
        });
      }
    }
  }
  if (error) {
    options.unshift({ value: retry, label: '重试加载目录', description: error });
  } else if (bounds?.hasEarlier) {
    options.unshift({ value: earlier, label: '查看更早的回合' });
  }
  return (
    <CommandDialog
      open={open}
      onOpenChange={changeOpen}
      onCloseAutoFocus={closeFocus}
      title="回合目录"
      placeholder="搜索已显示的回合…"
      emptyText="没有匹配的回合"
      trigger={
        <Button variant="ghost" size="sm">
          回合目录
        </Button>
      }
      options={options}
      onSelect={select}
      closeOnSelect={false}
      shortcut={false}
      loading={loading}
    />
  );
});
