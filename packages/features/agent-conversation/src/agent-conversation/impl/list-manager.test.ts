import { LifecyclePhase } from '@batonai/infra';
import { expect, it } from 'vitest';
import {
  createHarness,
  deferred,
  settle,
  summary,
} from '../../test-support/conversation-fixture.test';
import { AgentConversationJob } from './agent-conversation-job';

it('starts without waiting for the list, buffers pushes and retains deletion sequences', async () => {
  const harness = createHarness();
  const { data, service, container } = harness;
  const job = container.createInstance(AgentConversationJob);
  const response = deferred<Awaited<ReturnType<typeof data.listConversations>>>();
  data.listConversations.mockReturnValueOnce(response.promise);
  const removed: string[] = [];
  const listener = service.onDidDeleteConversation((id) => {
    removed.push(id);
  });
  const hold = service.open('c1');
  try {
    job.prepare(LifecyclePhase.Ready);
    await job.wait(LifecyclePhase.Ready);
    expect(data.listConversations).not.toHaveBeenCalled();
    const list = harness.list();
    expect(list).toBeDefined();
    list?.ready.resolve(true);
    await settle();
    expect(data.listConversations).toHaveBeenCalledTimes(1);
    list?.receive({ type: 'conversation.deleted', conversationId: 'c1', listSeq: 4 });
    list?.receive({
      type: 'conversation.summaries',
      listSeq: 3,
      conversations: [{ ...summary, listSeq: 3 }],
    });
    list?.receive({
      type: 'conversation.summaries',
      listSeq: 6,
      conversations: [{ ...summary, conversationId: 'c2', listSeq: 6, title: 'new' }],
    });
    list?.receive({
      type: 'conversation.summaries',
      listSeq: 5,
      conversations: [{ ...summary, conversationId: 'c2', listSeq: 5, title: 'old' }],
    });
    response.resolve({ listSeq: 2, conversations: [{ ...summary, listSeq: 2 }] });
    await settle();
    expect(service.list.ids).toEqual(['c2']);
    expect(service.list.summaries.get('c2')?.title).toBe('new');
    expect(service.list.deleted.get('c1')).toBe(4);
    expect(service.conversation('c1')).toBeUndefined();

    data.listConversations.mockResolvedValueOnce({ listSeq: 7, conversations: [] });
    await harness.resync();
    await settle();
    expect(service.list.ids).toEqual([]);
    expect(removed).toEqual(['c1', 'c2']);
  } finally {
    hold.dispose();
    listener.dispose();
    job.dispose();
    harness.dispose();
  }
});
