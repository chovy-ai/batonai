import type {
  ConversationEvent,
  Interaction,
  Item,
  ItemStatus,
  TurnContent,
  TurnNavigationEntry,
} from '@batonai/data-service';
import type { TimelineEntry, TimelineFindMatch } from '../session-base.interface';

const WORK_ITEM_KINDS = new Set([
  'reasoning',
  'command',
  'file_change',
  'tool_call',
  'image',
  'background_task',
]);

function applyItemEvent(event: ConversationEvent, order: string[], items: Map<string, Item>): void {
  if (event.type === 'item.started' || event.type === 'item.completed') {
    const next = event.payload;
    const existing = items.get(next.itemId);
    if (!existing) {
      order.push(next.itemId);
    }
    items.set(next.itemId, existing ? { ...existing, ...next } : { ...next });
    return;
  }
  const existing = items.get(event.itemId);
  if (!existing) {
    return;
  }
  if (event.type === 'item.updated') {
    items.set(event.itemId, { ...existing, ...event.payload });
  } else if (event.type === 'item.delta') {
    const field = event.payload.field;
    items.set(event.itemId, {
      ...existing,
      [field]: `${existing[field] ?? ''}${event.payload.text}`,
    });
  }
}

export function rebuildTurnItems(events: readonly ConversationEvent[]): readonly Item[] {
  const order: string[] = [];
  const items = new Map<string, Item>();
  for (const event of events) {
    applyItemEvent(event, order, items);
  }
  return order.map((id) => items.get(id)).filter((item): item is Item => item !== undefined);
}

function summarizeGroupStatus(items: readonly Item[]): ItemStatus {
  if (items.some((item) => item.status === 'in_progress')) {
    return 'in_progress';
  }
  if (items.some((item) => item.status === 'failed')) {
    return 'failed';
  }
  if (items.some((item) => item.status === 'declined')) {
    return 'declined';
  }
  if (items.some((item) => item.status === 'cancelled')) {
    return 'cancelled';
  }
  return 'completed';
}

function createNonWorkEntry(turnId: string, item: Item): TimelineEntry | undefined {
  if (item.kind === 'assistant_text') {
    return { kind: 'assistant_text', id: `item:${item.itemId}`, turnId, item };
  }
  if (item.kind === 'delegation') {
    return { kind: 'delegation', id: `item:${item.itemId}`, turnId, item };
  }
  if (item.kind === 'compaction') {
    return { kind: 'compaction', id: `item:${item.itemId}`, turnId, item };
  }
  if (item.kind === 'error') {
    return { kind: 'error', id: `item:${item.itemId}`, turnId, item, reason: item.error };
  }
  return undefined;
}

function isStandaloneTodo(item: Item): boolean {
  return item.kind === 'tool_call' && item.tool === 'TodoWrite';
}

function appendAnchoredApprovals(
  turnId: string,
  itemIds: readonly string[],
  anchoredByItemId: Map<string, Interaction[]>,
  entries: TimelineEntry[],
): void {
  for (const itemId of itemIds) {
    const attached = anchoredByItemId.get(itemId);
    if (!attached) {
      continue;
    }
    for (const interaction of attached) {
      entries.push({
        kind: 'interaction',
        id: `interaction:${interaction.interactionId}`,
        turnId,
        interaction,
      });
    }
    anchoredByItemId.delete(itemId);
  }
}

function collectTurnInteractions(
  interactions: readonly Interaction[],
  turnItemIds: ReadonlySet<string>,
) {
  const anchoredApprovals = new Map<string, Interaction[]>();
  const resolvedInteractions: Interaction[] = [];

  for (const interaction of interactions) {
    if (interaction.status !== 'pending') {
      resolvedInteractions.push(interaction);
      continue;
    }
    if (
      interaction.kind === 'approval' &&
      interaction.itemId &&
      turnItemIds.has(interaction.itemId)
    ) {
      const list = anchoredApprovals.get(interaction.itemId) ?? [];
      list.push(interaction);
      anchoredApprovals.set(interaction.itemId, list);
    }
  }
  return { anchoredApprovals, resolvedInteractions };
}

function appendTurnTerminalStatus(
  turnContent: TurnContent,
  items: readonly Item[],
  entries: TimelineEntry[],
): void {
  if (items.some((item) => item.kind === 'error')) {
    return;
  }
  const turnId = turnContent.turn.turnId;
  if (turnContent.turn.status === 'failed' && turnContent.turn.reason) {
    entries.push({
      kind: 'error',
      id: `turn-error:${turnId}`,
      turnId,
      reason: turnContent.turn.reason,
    });
  } else if (turnContent.turn.status === 'interrupted') {
    entries.push({
      kind: 'error',
      id: `turn-interrupted:${turnId}`,
      turnId,
      reason: turnContent.turn.reason,
    });
  }
}

function appendTurnEntries(turnContent: TurnContent, entries: TimelineEntry[]): void {
  const turnId = turnContent.turn.turnId;

  for (const message of turnContent.messages) {
    if (message.role === 'user' && message.kind !== 'delegation') {
      entries.push({ kind: 'user_message', id: `msg:${message.messageId}`, turnId, message });
    }
  }

  const items = rebuildTurnItems(turnContent.events);
  const turnItemIds = new Set(items.map((item) => item.itemId));
  const { anchoredApprovals, resolvedInteractions } = collectTurnInteractions(
    turnContent.interactions,
    turnItemIds,
  );

  let pendingWork: Item[] = [];
  let pendingDelegations: Item[] = [];
  const flushWork = () => {
    if (pendingWork.length === 0) {
      return;
    }
    const groupItems = pendingWork;
    const firstId = groupItems[0]?.itemId ?? turnId;
    entries.push({
      kind: 'work_group',
      id: `work:${turnId}:${firstId}`,
      turnId,
      items: groupItems,
      status: summarizeGroupStatus(groupItems),
    });
    pendingWork = [];
    appendAnchoredApprovals(
      turnId,
      groupItems.map((item) => item.itemId),
      anchoredApprovals,
      entries,
    );
  };
  const flushDelegations = () => {
    if (pendingDelegations.length === 0) {
      return;
    }
    const groupItems = pendingDelegations;
    pendingDelegations = [];
    if (groupItems.length === 1 && groupItems[0]) {
      const only = groupItems[0];
      entries.push({ kind: 'delegation', id: `item:${only.itemId}`, turnId, item: only });
      appendAnchoredApprovals(turnId, [only.itemId], anchoredApprovals, entries);
      return;
    }
    const firstId = groupItems[0]?.itemId ?? turnId;
    entries.push({
      kind: 'delegation_group',
      id: `delegations:${turnId}:${firstId}`,
      turnId,
      items: groupItems,
    });
    appendAnchoredApprovals(
      turnId,
      groupItems.map((item) => item.itemId),
      anchoredApprovals,
      entries,
    );
  };

  for (const item of items) {
    if (item.kind === 'delegation') {
      flushWork();
      pendingDelegations.push(item);
    } else if (isStandaloneTodo(item)) {
      flushWork();
      flushDelegations();
      entries.push({
        kind: 'work_group',
        id: `work:${turnId}:${item.itemId}`,
        turnId,
        items: [item],
        status: item.status,
      });
      appendAnchoredApprovals(turnId, [item.itemId], anchoredApprovals, entries);
    } else if (WORK_ITEM_KINDS.has(item.kind)) {
      flushDelegations();
      pendingWork.push(item);
    } else {
      flushWork();
      flushDelegations();
      const entry = createNonWorkEntry(turnId, item);
      if (entry) {
        entries.push(entry);
      }
      appendAnchoredApprovals(turnId, [item.itemId], anchoredApprovals, entries);
    }
  }
  flushWork();
  flushDelegations();
  appendTurnTerminalStatus(turnContent, items, entries);

  for (const interaction of resolvedInteractions) {
    entries.push({
      kind: 'interaction',
      id: `interaction:${interaction.interactionId}`,
      turnId,
      interaction,
    });
  }
}

export function buildTimelineEntries(turns: readonly TurnContent[]): readonly TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  for (const turnContent of turns) {
    appendTurnEntries(turnContent, entries);
  }
  return entries.map((entry, index) => {
    if (entry.kind !== 'user_message') {
      return entry;
    }
    const prev = entries[index - 1];
    const next = entries[index + 1];
    const groupedWithPrevious = prev?.kind === 'user_message';
    const groupedWithNext = next?.kind === 'user_message';
    const continuesSteer =
      groupedWithPrevious && Boolean(entry.message.steered) && Boolean(prev.message.steered);
    if (!groupedWithPrevious && !groupedWithNext) {
      return entry;
    }
    return {
      ...entry,
      groupedWithPrevious,
      groupedWithNext,
      continuesSteer,
    };
  });
}

export function deriveTurnNavigation(
  turns: readonly TurnContent[],
): readonly TurnNavigationEntry[] {
  return turns.map((turnContent) => {
    const firstUser = turnContent.messages.find((msg) => msg.role === 'user');
    return {
      turnId: turnContent.turn.turnId,
      index: turnContent.turn.index,
      preview: (firstUser?.text ?? '').trim().slice(0, 80),
    };
  });
}

export function extractPendingInteractions(turns: readonly TurnContent[]): readonly Interaction[] {
  const pending: Interaction[] = [];
  for (const turnContent of turns) {
    for (const interaction of turnContent.interactions) {
      if (interaction.status === 'pending') {
        pending.push(interaction);
      }
    }
  }
  return pending;
}

function countOccurrences(haystack: string, needle: string): number {
  const lower = haystack.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= lower.length) {
    const idx = lower.indexOf(needle, pos);
    if (idx < 0) {
      break;
    }
    count += 1;
    pos = idx + needle.length;
  }
  return count;
}

function entrySearchableText(entry: TimelineEntry): string {
  switch (entry.kind) {
    case 'user_message':
      return entry.message.text;
    case 'assistant_text':
      return entry.item.text ?? '';
    case 'work_group':
      return entry.items
        .map((item) =>
          [
            item.text ?? '',
            item.command ?? '',
            item.output ?? '',
            item.tool ?? '',
            item.error?.msg ?? '',
          ].join('\n'),
        )
        .join('\n');
    case 'delegation':
      return entry.item.text ?? entry.item.provider ?? '';
    case 'delegation_group':
      return entry.items.map((item) => item.text ?? item.provider ?? '').join('\n');
    case 'compaction':
      return entry.item.text ?? '';
    case 'error':
      return entry.reason?.msg ?? entry.item?.text ?? '';
    case 'interaction':
      return JSON.stringify(entry.interaction.request);
  }
}

export function computeFindMatches(
  entries: readonly TimelineEntry[],
  query: string,
): readonly TimelineFindMatch[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [];
  }
  const matches: TimelineFindMatch[] = [];
  for (const entry of entries) {
    const count = countOccurrences(entrySearchableText(entry), normalized);
    for (let occurrence = 0; occurrence < count; occurrence += 1) {
      matches.push({ entryId: entry.id, occurrence });
    }
  }
  return matches;
}

export function computeFindMatchIds(
  entries: readonly TimelineEntry[],
  query: string,
): readonly string[] {
  return computeFindMatches(entries, query).map((match) => match.entryId);
}
