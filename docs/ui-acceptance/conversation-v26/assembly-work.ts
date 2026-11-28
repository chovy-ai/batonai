import type { Item } from '@batonai/data-service';
import type { ConversationModel } from '../../../packages/features/agent-conversation/src/agent-conversation/impl/conversation-model';
import { ItemModel } from '../../../packages/features/agent-conversation/src/agent-conversation/impl/item-model';
import type { TurnModel } from '../../../packages/features/agent-conversation/src/agent-conversation/impl/turn-model';
import { inspectorPatch } from './inspector-fixtures';

/** Populate the v26 work and delegation rows through the live model's normal projection. */
export function assemblyWork(model: ConversationModel, turn: TurnModel, firstSeq: number) {
  const items: Item[] = [
    {
      itemId: 'completed-file-change',
      kind: 'file_change',
      status: 'completed',
      changes: [
        { path: 'conversation-detail-header.tsx', kind: 'update', diff: inspectorPatch },
        { path: 'conversation-side-panel.tsx', kind: 'update' },
      ],
    },
    {
      itemId: 'completed-typecheck',
      kind: 'command',
      status: 'completed',
      command: 'pnpm typecheck',
      output: 'Type check passed',
      exitCode: 0,
      durationMs: 1200,
    },
    {
      itemId: 'completed-delegation',
      kind: 'delegation',
      status: 'completed',
      text: 'Verify dark-mode border & overlay contrast',
      provider: 'codex',
      owner: { kind: 'conversation', id: 'contrast-check' },
      durationMs: 19000,
    },
  ];
  items.forEach((data, index) => {
    const seq = firstSeq + index;
    model.items.set(data.itemId, new ItemModel(data, seq, seq));
    turn.itemIds.push(data.itemId);
    turn.entries.push({ type: 'item', id: data.itemId, seq });
  });
  return firstSeq + items.length;
}

/** Keep the motion fixture's single command separate from the full three-pane example. */
export function assemblyWorkSequence(
  model: ConversationModel,
  turn: TurnModel,
  variant: string,
  index: number,
) {
  if (variant === 'three-pane') {
    return assemblyWork(model, turn, 1);
  }
  if ((variant === 'active' || variant === 'queue-inspector') && index === 1) {
    // v26 names this changed file. Preserve the v6 per-file presentation instead
    // of inventing the two unnamed paths in the drawing's aggregate count.
    const data: Item = {
      itemId: 'queue-file-change',
      kind: 'file_change',
      status: 'completed',
      changes: [{ path: 'conversation-queue.tsx', kind: 'update' }],
    };
    model.items.set(data.itemId, new ItemModel(data, 5, 5));
    turn.itemIds.push(data.itemId);
    turn.entries.push({ type: 'item', id: data.itemId, seq: 5 });
    return 6;
  }
  if (variant !== 'work-motion' || index !== 0) {
    return index * 4 + 1;
  }
  const data: Item = {
    itemId: 'completed-command',
    kind: 'command',
    status: 'completed',
    command: 'pnpm typecheck',
    output: 'Type check passed',
    exitCode: 0,
    durationMs: 1200,
  };
  model.items.set(data.itemId, new ItemModel(data, 1, 1));
  turn.itemIds.push(data.itemId);
  turn.entries.push({ type: 'item', id: data.itemId, seq: 1 });
  return 2;
}
