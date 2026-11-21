import {
  ConversationTurnNavigator,
  ConversationViewport,
  type ConversationViewportProps,
} from '@batonai/ui/components';
import { memo, useMemo, useState } from 'react';
import type { ConversationTurn } from './preview-conversation-types';
import type { PreviewDisclosures } from './preview-disclosure';
import { PreviewTurn } from './preview-turn';
import { shouldVirtualizeConversation } from './preview-virtualization';

const findPrompt: ConversationViewportProps['getItemAnchor'] = (row) =>
  row.querySelector('[data-slot="conversation-message"][data-variant="bubble"]');

export const PreviewTranscript = memo(function PreviewTranscript({
  turns,
  onForkTurn,
}: {
  turns: readonly ConversationTurn[];
  onForkTurn?: (id: string) => void;
}) {
  const [disclosures] = useState<PreviewDisclosures>(() => new Map());
  const byId = useMemo(() => new Map(turns.map((turn) => [turn.id, turn])), [turns]);
  const itemIds = useMemo(() => turns.map(({ id }) => id), [turns]);
  const items = useMemo(
    () =>
      turns.flatMap(({ id, prompt, attachments }) => {
        const summary = prompt?.trim().replace(/\s+/g, ' ') || attachments?.[0];
        return summary ? [{ id, summary }] : [];
      }),
    [turns],
  );
  const virtualized = useMemo(() => shouldVirtualizeConversation(turns), [turns]);
  const renderItem = useMemo<ConversationViewportProps['renderItem']>(
    () => (id, preservePosition) => {
      const turn = byId.get(id);
      return (
        turn && (
          <PreviewTurn
            turn={turn}
            disclosures={disclosures}
            onDisclosureChange={preservePosition}
            onForkTurn={onForkTurn}
          />
        )
      );
    },
    [byId, disclosures, onForkTurn],
  );
  const renderNavigation = useMemo<NonNullable<ConversationViewportProps['renderNavigation']>>(
    () => (activeId, scrollToItem) => (
      <ConversationTurnNavigator
        items={items}
        activeId={items.some(({ id }) => id === activeId) ? activeId : items.at(-1)?.id}
        onLocate={scrollToItem}
      />
    ),
    [items],
  );

  return (
    <ConversationViewport
      label="Agent 对话流"
      itemIds={itemIds}
      virtualized={virtualized}
      getItemAnchor={findPrompt}
      renderItem={renderItem}
      renderNavigation={items.length > 1 ? renderNavigation : undefined}
      empty={
        <p className="flex min-h-20 items-center justify-center text-label text-muted-foreground">
          暂无对话消息
        </p>
      }
    />
  );
});
