import type {
  ConversationEvent,
  Interaction,
  Item,
  Message,
  Turn,
  TurnContent,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import { describe, expect, it } from 'vitest';
import { applyEvent, applyTurnContent as applyTaskTurnContent } from './apply-event';
import { SessionModel } from './session-model';

function applyTaskEvent(model: SessionModel, event: ConversationEvent) {
  if (event.seq > model.seq) {
    applyEvent(model, event);
    model.seq = event.seq;
  }
}

const NOW = '2026-11-26T10:00:00Z';

function envelope(seq: number, itemId = '', firstSeq = seq, turnId = 'turn-1') {
  return {
    seq,
    turnId,
    turnSeq: seq,
    itemId,
    final: false,
    createdAt: NOW,
    firstSeq,
    firstAt: NOW,
  };
}

function makeTurn(overrides: Partial<Turn> = {}): Turn {
  return {
    turnId: 'turn-1',
    index: 1,
    status: 'running',
    startedAt: NOW,
    ...overrides,
  };
}

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    messageId: 'msg-1',
    turnId: 'turn-1',
    role: 'user',
    submissionId: 'sub-1',
    text: 'Run tests and fix failures',
    files: [],
    paths: [],
    steered: false,
    createdAt: NOW,
    ...overrides,
  };
}

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    itemId: 'item-1',
    kind: 'assistant_text',
    status: 'in_progress',
    text: '',
    ...overrides,
  };
}

function makeInteraction(overrides: Partial<Interaction> = {}): Interaction {
  return {
    interactionId: 'int-1',
    turnId: 'turn-1',
    kind: 'question',
    status: 'pending',
    detached: false,
    request: { questions: [] },
    createdAt: NOW,
    ...overrides,
  };
}

describe('applyTaskEvent & applyTaskTurnContent', () => {
  it('reduces turn, user message, item deltas, and completion in seq order', () => {
    const model = new SessionModel();

    const events: ConversationEvent[] = [
      {
        ...envelope(1),
        type: 'turn.started',
        payload: makeTurn({ status: 'running' }),
      },
      {
        ...envelope(2),
        type: 'message.created',
        payload: makeMessage(),
      },
      {
        ...envelope(3, 'item-1', 3),
        type: 'item.started',
        payload: makeItem({ text: 'Hello' }),
      },
      {
        ...envelope(4, 'item-1', 3),
        type: 'item.delta',
        payload: { field: 'text', text: ', world' },
      },
      // Duplicate / stale seq should be ignored
      {
        ...envelope(3, 'item-1', 3),
        type: 'item.delta',
        payload: { field: 'text', text: ' STALE' },
      },
      {
        ...envelope(5, 'item-1', 3),
        type: 'item.completed',
        payload: makeItem({ status: 'completed', text: 'Hello, world!' }),
      },
      {
        ...envelope(6, '', 1),
        type: 'turn.completed',
        payload: makeTurn({ status: 'completed', completedAt: NOW }),
      },
    ];

    runInAction(() => {
      for (const event of events) {
        applyTaskEvent(model, event);
      }
    });

    expect(model.seq).toBe(6);
    expect(model.turnIds).toEqual(['turn-1']);
    const turn = model.turns.get('turn-1');
    expect(turn?.turn.status).toBe('completed');
    expect(turn?.entries.map((entry) => `${entry.type}:${entry.id}`)).toEqual([
      'user_message:msg-1',
      'item:item-1',
    ]);
    expect(model.items.get('item-1')?.text).toBe('Hello, world!');
    expect(model.items.get('item-1')?.status).toBe('completed');
  });

  it('tracks question interactions as timeline entries and clears pending state when resolved', () => {
    const model = new SessionModel();

    runInAction(() => {
      applyTaskEvent(model, {
        ...envelope(1),
        type: 'turn.started',
        payload: makeTurn(),
      });
      applyTaskEvent(model, {
        ...envelope(2),
        type: 'interaction.requested',
        payload: makeInteraction({ status: 'pending' }),
      });
    });

    const interaction = model.interactions.get('int-1');
    expect(interaction?.interaction.status).toBe('pending');
    expect(model.turns.get('turn-1')?.entries).toHaveLength(1);

    runInAction(() => {
      applyTaskEvent(model, {
        ...envelope(3, '', 2),
        type: 'interaction.resolved',
        payload: makeInteraction({ status: 'answered' }),
      });
    });

    expect(model.interactions.get('int-1')?.interaction.status).toBe('answered');
    expect(model.turns.get('turn-1')?.entries).toHaveLength(1);
  });

  it('orders turns by turn.index when older TurnContent pages are applied later', () => {
    const model = new SessionModel();

    expect(model.latestTurn).toBeUndefined();
    const turn2: TurnContent = {
      turn: makeTurn({ turnId: 'turn-2', index: 2, status: 'completed' }),
      messages: [makeMessage({ messageId: 'msg-2', turnId: 'turn-2' })],
      events: [],
      interactions: [],
    };
    const turn1: TurnContent = {
      turn: makeTurn({ turnId: 'turn-1', index: 1, status: 'completed' }),
      messages: [makeMessage({ messageId: 'msg-1', turnId: 'turn-1' })],
      events: [],
      interactions: [
        makeInteraction({ interactionId: 'int-detached', turnId: 'turn-1', detached: true }),
      ],
    };

    runInAction(() => {
      applyTaskTurnContent(model, turn2);
      applyTaskTurnContent(model, turn1);
    });

    expect(model.turnIds).toEqual(['turn-1', 'turn-2']);
    expect(model.latestTurn?.turn.index).toBe(2);
    runInAction(() => {
      applyTaskTurnContent(model, {
        turn: makeTurn({ turnId: 'turn-3', index: 3, status: 'running' }),
        messages: [],
        events: [],
        interactions: [],
      });
    });
    expect(model.latestTurn?.turn.index).toBe(3);
    expect(model.turns.get('turn-1')?.entries.some((e) => e.id === 'int-detached')).toBe(true);
  });
});
