import type { Interaction } from '@batonai/data-service';
import { expect, it } from 'vitest';
import {
  createHarness,
  instant,
  settle,
  snapshot,
  turn,
} from '../../test-support/session-runtime.test';

it('merges a located historical window while keeping the recent transcript contiguous', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const recent = {
    turn: { ...turn, turnId: 'recent', index: 12 },
    messages: [],
    events: [],
    interactions: [],
  };
  const earlier = { ...recent, turn: { ...turn, turnId: 'earlier', index: 1 } };
  data.getConversation.mockResolvedValueOnce({ ...snapshot, turns: [recent], hasOlderTurns: true });
  const hold = service.open('c1', { source: harness.source('c1') });
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    const entries = [{ turnId: 'earlier', index: 1, preview: 'Old prompt' }];
    data.getTurnNavigation.mockResolvedValueOnce({
      count: 12,
      entries,
      turns: [],
      hasEarlier: false,
      hasLater: true,
    });
    await service.readTurnNavigation('c1', { aroundIndex: 1 });
    const model = service.session('c1');
    expect(model?.navigationEntries.get(1)).toEqual(entries[0]);
    expect(model?.orderedTurnIds).toEqual(['recent']);
    data.getTurnNavigation.mockResolvedValueOnce({
      count: 12,
      entries,
      turns: [earlier],
      hasEarlier: false,
      hasLater: true,
    });
    await service.readTurnNavigation('c1', {
      aroundIndex: 1,
      includeTurns: true,
    });
    expect(model?.orderedTurnIds).toEqual(['earlier', 'recent']);
    expect(model?.recentTurnIds).toEqual(['recent']);
    await service.loadOlder('c1');
    expect(data.listTurns).toHaveBeenCalledWith('c1', 12, 10, expect.any(AbortSignal));
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it.each(['resync', 'reconnect', 'reopen'])(
  'calibrates a detached interaction from older history during %s with an unchanged sequence',
  async (recovery) => {
    const harness = createHarness();
    const { service, data, topics, status } = harness;
    const interaction: Interaction = {
      interactionId: 'approval',
      turnId: 't1',
      kind: 'approval',
      status: 'pending',
      detached: false,
      request: { tool: 'command', command: '', cwd: '', paths: [], reason: '', input: null },
      createdAt: instant,
    };
    const content = { turn, interactions: [interaction], messages: [], events: [] };
    data.getConversation.mockResolvedValueOnce({ ...snapshot, lastSeq: 12, turns: [content] });
    let hold = service.open('c1', { source: harness.source('c1') });
    try {
      topics.get('c1')?.ready.resolve(true);
      await settle();
      const current = service.session('c1');
      expect(current?.interactions.get('approval')?.interaction.detached).toBe(false);
      expect(current?.pendingApprovalIds).toEqual(['approval']);
      data.getConversation.mockResolvedValueOnce({ ...snapshot, lastSeq: 12, hasOlderTurns: true });
      data.listTurns.mockResolvedValueOnce({
        hasOlderTurns: false,
        turns: [{ ...content, interactions: [{ ...interaction, detached: true }] }],
      });
      if (recovery === 'reconnect') {
        status.fire('disconnected');
        status.fire('connected');
      } else if (recovery === 'reopen') {
        hold.dispose();
        hold = service.open('c1', { source: harness.source('c1') });
        topics.get('c1')?.ready.resolve(true);
      } else {
        await harness.resync();
      }
      await service.ready('c1');
      expect(data.listTurns).toHaveBeenCalledWith('c1', 2, 1, expect.any(AbortSignal));
      expect(current?.seq).toBe(12);
      expect(current?.interactions.get('approval')?.interaction.detached).toBe(true);
      expect(current?.pendingApprovalIds).toEqual(['approval']);
      expect(current?.turns.get('t1')?.rows).toContainEqual({
        type: 'interaction',
        id: 'approval',
      });
    } finally {
      hold.dispose();
      harness.dispose();
    }
  },
);
