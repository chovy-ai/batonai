import { delegationToolServer, type ItemKind, type ItemStatus } from '@batonai/data-service';
import type { TurnRow } from '../agent-conversation/agent-conversation.interface';

export interface ProjectedItem {
  readonly kind: ItemKind;
  readonly parentItemId?: string;
  readonly status?: ItemStatus;
  readonly data?: { readonly server?: string };
}

export type TurnEntry =
  | { readonly type: 'item'; readonly id: string; readonly seq: number }
  | { readonly type: 'user_message' | 'interaction'; readonly id: string; readonly seq: number };

type VisibleEntry = { type: 'user_message' | 'interaction' | ItemKind; id: string };

export function projectTurnRows(
  entries: readonly TurnEntry[],
  items: ReadonlyMap<string, ProjectedItem>,
): TurnRow[] {
  const visible = visibleEntries(entries, items);
  const rows: TurnRow[] = [];
  let reasoning: string[] = [];
  for (const { type, id } of visible) {
    if (type === 'reasoning') {
      reasoning.push(id);
      continue;
    }
    if (type === 'assistant_text') {
      rows.push({ type, id, reasoningIds: reasoning });
      reasoning = [];
      continue;
    }
    const last = rows.at(-1);
    if (isTool(type) && last?.type === 'tool_group') {
      last.ids.push(...reasoning, id);
      reasoning = [];
      continue;
    }
    appendReasoning(rows, reasoning);
    reasoning = [];
    if (
      type === 'user_message' ||
      type === 'interaction' ||
      type === 'compaction' ||
      type === 'delegation'
    ) {
      rows.push({ type, id });
    } else if (isTool(type)) {
      rows.push({ type: 'tool_group', ids: [id] });
    }
  }
  appendReasoning(rows, reasoning);
  return rows;
}

function visibleEntries(
  entries: readonly TurnEntry[],
  items: ReadonlyMap<string, ProjectedItem>,
): VisibleEntry[] {
  const result: VisibleEntry[] = [];
  for (const entry of entries) {
    if (entry.type !== 'item') {
      result.push(entry);
      continue;
    }
    const item = items.get(entry.id);
    if (!item || item.parentItemId || isHiddenDelegationCall(item)) {
      continue;
    }
    if (
      item.kind === 'assistant_text' ||
      item.kind === 'reasoning' ||
      item.kind === 'compaction' ||
      item.kind === 'delegation' ||
      isTool(item.kind)
    ) {
      result.push({ type: item.kind, id: entry.id });
    }
  }
  return result;
}

/** The delegation card stands for the agent's delegation tool calls; only failed ones stay visible. */
function isHiddenDelegationCall(item: ProjectedItem): boolean {
  return (
    item.kind === 'tool_call' &&
    item.data?.server === delegationToolServer &&
    item.status !== 'failed'
  );
}

function appendReasoning(rows: TurnRow[], ids: readonly string[]): void {
  for (const id of ids) {
    rows.push({ type: 'assistant_text', id, reasoningIds: [] });
  }
}

function isTool(kind: VisibleEntry['type']): boolean {
  return (
    kind === 'command' ||
    kind === 'background_task' ||
    kind === 'file_change' ||
    kind === 'tool_call' ||
    kind === 'image' ||
    kind === 'error'
  );
}
