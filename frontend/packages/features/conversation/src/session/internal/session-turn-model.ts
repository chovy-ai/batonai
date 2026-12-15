import type { Interaction, ItemStatus, Message, Turn } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ISessionItemModel,
  ISessionTurnModel,
  TimelineEntry,
} from '../contract/session.interface';
import type { SessionItemModel } from './session-item-model';

const WORK_ITEM_KINDS = new Set([
  'reasoning',
  'command',
  'file_change',
  'tool_call',
  'image',
  'background_task',
]);

export interface SessionTurnLookup {
  readonly messagesById: ReadonlyMap<string, Message>;
  readonly itemsById: ReadonlyMap<string, SessionItemModel>;
  readonly interactionsById: ReadonlyMap<string, Interaction>;
}

function parseTimestampMs(iso: string | undefined): number | undefined {
  if (!iso) {
    return undefined;
  }
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : ms;
}

function summarizeGroupStatus(items: readonly ISessionItemModel[]): ItemStatus {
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

function isStandaloneTodo(item: ISessionItemModel): boolean {
  return item.kind === 'tool_call' && item.tool === 'TodoWrite';
}

function createNonWorkEntry(turnId: string, item: ISessionItemModel): TimelineEntry | undefined {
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

function appendInteractionEntry(
  turnId: string,
  interaction: Interaction,
  entries: TimelineEntry[],
): void {
  entries.push({
    kind: 'interaction',
    id: `interaction:${interaction.interactionId}`,
    turnId,
    interaction,
  });
}

function appendAnchoredInteractions(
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
      appendInteractionEntry(turnId, interaction, entries);
    }
    anchoredByItemId.delete(itemId);
  }
}

function collectTurnInteractions(
  interactions: readonly Interaction[],
  turnItemIds: ReadonlySet<string>,
) {
  const anchoredInteractions = new Map<string, Interaction[]>();
  const unanchoredResolved: Interaction[] = [];

  for (const interaction of interactions) {
    const hasAnchor = Boolean(interaction.itemId && turnItemIds.has(interaction.itemId));
    if (
      hasAnchor &&
      interaction.itemId &&
      (interaction.status !== 'pending' || interaction.kind === 'approval')
    ) {
      const list = anchoredInteractions.get(interaction.itemId) ?? [];
      list.push(interaction);
      anchoredInteractions.set(interaction.itemId, list);
      continue;
    }
    if (interaction.status !== 'pending') {
      unanchoredResolved.push(interaction);
    }
  }
  return { anchoredInteractions, unanchoredResolved };
}

function takeUnanchoredBefore(
  unanchoredResolved: readonly Interaction[],
  startIndex: number,
  itemTs: number | undefined,
): { readonly ready: readonly Interaction[]; readonly nextIndex: number } {
  if (itemTs === undefined) {
    return { ready: [], nextIndex: startIndex };
  }
  const ready: Interaction[] = [];
  let idx = startIndex;
  while (idx < unanchoredResolved.length) {
    const candidate = unanchoredResolved[idx];
    const candidateTs = parseTimestampMs(candidate?.createdAt);
    if (!candidate || candidateTs === undefined || candidateTs >= itemTs) {
      break;
    }
    ready.push(candidate);
    idx += 1;
  }
  return { ready, nextIndex: idx };
}

function flushWorkGroup(
  turnId: string,
  pendingWork: ISessionItemModel[],
  anchoredInteractions: Map<string, Interaction[]>,
  entries: TimelineEntry[],
): void {
  if (pendingWork.length === 0) {
    return;
  }
  const groupItems = pendingWork.splice(0, pendingWork.length);
  const firstId = groupItems[0]?.itemId ?? turnId;
  entries.push({
    kind: 'work_group',
    id: `work:${turnId}:${firstId}`,
    turnId,
    items: groupItems,
    status: summarizeGroupStatus(groupItems),
  });
  appendAnchoredInteractions(
    turnId,
    groupItems.map((item) => item.itemId),
    anchoredInteractions,
    entries,
  );
}

function flushDelegationGroup(
  turnId: string,
  pendingDelegations: ISessionItemModel[],
  anchoredInteractions: Map<string, Interaction[]>,
  entries: TimelineEntry[],
): void {
  if (pendingDelegations.length === 0) {
    return;
  }
  const groupItems = pendingDelegations.splice(0, pendingDelegations.length);
  if (groupItems.length === 1 && groupItems[0]) {
    const only = groupItems[0];
    entries.push({ kind: 'delegation', id: `item:${only.itemId}`, turnId, item: only });
    appendAnchoredInteractions(turnId, [only.itemId], anchoredInteractions, entries);
    return;
  }
  const firstId = groupItems[0]?.itemId ?? turnId;
  entries.push({
    kind: 'delegation_group',
    id: `delegations:${turnId}:${firstId}`,
    turnId,
    items: groupItems,
  });
  appendAnchoredInteractions(
    turnId,
    groupItems.map((item) => item.itemId),
    anchoredInteractions,
    entries,
  );
}

function appendTurnItem(
  turnId: string,
  item: ISessionItemModel,
  pendingWork: ISessionItemModel[],
  pendingDelegations: ISessionItemModel[],
  anchoredInteractions: Map<string, Interaction[]>,
  entries: TimelineEntry[],
): void {
  if (item.kind === 'delegation') {
    flushWorkGroup(turnId, pendingWork, anchoredInteractions, entries);
    pendingDelegations.push(item);
    return;
  }
  if (isStandaloneTodo(item)) {
    flushWorkGroup(turnId, pendingWork, anchoredInteractions, entries);
    flushDelegationGroup(turnId, pendingDelegations, anchoredInteractions, entries);
    entries.push({
      kind: 'work_group',
      id: `work:${turnId}:${item.itemId}`,
      turnId,
      items: [item],
      status: item.status,
    });
    appendAnchoredInteractions(turnId, [item.itemId], anchoredInteractions, entries);
    return;
  }
  if (WORK_ITEM_KINDS.has(item.kind)) {
    flushDelegationGroup(turnId, pendingDelegations, anchoredInteractions, entries);
    pendingWork.push(item);
    if (anchoredInteractions.has(item.itemId)) {
      flushWorkGroup(turnId, pendingWork, anchoredInteractions, entries);
    }
    return;
  }
  flushWorkGroup(turnId, pendingWork, anchoredInteractions, entries);
  flushDelegationGroup(turnId, pendingDelegations, anchoredInteractions, entries);
  const entry = createNonWorkEntry(turnId, item);
  if (entry) {
    entries.push(entry);
  }
  appendAnchoredInteractions(turnId, [item.itemId], anchoredInteractions, entries);
}

function appendTurnTerminalStatus(
  turn: Turn,
  items: readonly ISessionItemModel[],
  entries: TimelineEntry[],
): void {
  if (items.some((item) => item.kind === 'error')) {
    return;
  }
  if (turn.status === 'failed' && turn.reason) {
    entries.push({
      kind: 'error',
      id: `turn-error:${turn.turnId}`,
      turnId: turn.turnId,
      reason: turn.reason,
    });
  } else if (turn.status === 'interrupted') {
    entries.push({
      kind: 'error',
      id: `turn-interrupted:${turn.turnId}`,
      turnId: turn.turnId,
      reason: turn.reason,
    });
  }
}

function projectTurnEntries(
  turn: Turn,
  messages: readonly Message[],
  items: readonly ISessionItemModel[],
  interactions: readonly Interaction[],
): readonly TimelineEntry[] {
  const turnId = turn.turnId;
  const entries: TimelineEntry[] = [];

  for (const message of messages) {
    if (message.role === 'user' && message.kind !== 'delegation') {
      entries.push({ kind: 'user_message', id: `msg:${message.messageId}`, turnId, message });
    }
  }

  const turnItemIds = new Set(items.map((item) => item.itemId));
  const { anchoredInteractions, unanchoredResolved } = collectTurnInteractions(
    interactions,
    turnItemIds,
  );
  let nextUnanchoredIndex = 0;
  const pendingWork: ISessionItemModel[] = [];
  const pendingDelegations: ISessionItemModel[] = [];

  for (const item of items) {
    const itemTs = parseTimestampMs(item.firstAt) ?? parseTimestampMs(item.updatedAt);
    const { ready, nextIndex } = takeUnanchoredBefore(
      unanchoredResolved,
      nextUnanchoredIndex,
      itemTs,
    );
    if (ready.length > 0) {
      flushWorkGroup(turnId, pendingWork, anchoredInteractions, entries);
      flushDelegationGroup(turnId, pendingDelegations, anchoredInteractions, entries);
      for (const interaction of ready) {
        appendInteractionEntry(turnId, interaction, entries);
      }
      nextUnanchoredIndex = nextIndex;
    }
    appendTurnItem(turnId, item, pendingWork, pendingDelegations, anchoredInteractions, entries);
  }
  flushWorkGroup(turnId, pendingWork, anchoredInteractions, entries);
  flushDelegationGroup(turnId, pendingDelegations, anchoredInteractions, entries);

  for (const interaction of unanchoredResolved.slice(nextUnanchoredIndex)) {
    appendInteractionEntry(turnId, interaction, entries);
  }

  appendTurnTerminalStatus(turn, items, entries);
  return entries;
}

export class SessionTurnModel implements ISessionTurnModel {
  readonly turnId: string;
  turn: Turn;
  messageIds: string[] = [];
  itemIds: string[] = [];
  interactionIds: string[] = [];

  constructor(
    turn: Turn,
    readonly lookup: SessionTurnLookup,
  ) {
    this.turnId = turn.turnId;
    this.turn = turn;
    makeAutoObservable(this, {
      turn: observable.ref,
      messageIds: observable.shallow,
      itemIds: observable.shallow,
      interactionIds: observable.shallow,
      lookup: false,
    });
  }

  get messages(): readonly Message[] {
    const out: Message[] = [];
    for (const id of this.messageIds) {
      const msg = this.lookup.messagesById.get(id);
      if (msg) {
        out.push(msg);
      }
    }
    return out;
  }

  get items(): readonly ISessionItemModel[] {
    const out: ISessionItemModel[] = [];
    for (const id of this.itemIds) {
      const item = this.lookup.itemsById.get(id);
      if (item) {
        out.push(item);
      }
    }
    return out;
  }

  get interactions(): readonly Interaction[] {
    const out: Interaction[] = [];
    for (const id of this.interactionIds) {
      const interaction = this.lookup.interactionsById.get(id);
      if (interaction) {
        out.push(interaction);
      }
    }
    return out;
  }

  get timelineEntries(): readonly TimelineEntry[] {
    return projectTurnEntries(this.turn, this.messages, this.items, this.interactions);
  }
}
