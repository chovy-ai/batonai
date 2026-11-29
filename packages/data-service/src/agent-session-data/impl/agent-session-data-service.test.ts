import type { IDaemonStreamService, IDaemonTransportService } from '@batonai/infra';
import { GetSessionDataSchema } from '@batonai/proto/daemon/v1/agent-session';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { AgentSessionDataService } from './agent-session-data-service';

it('keeps session ownership in commands and subscribes to exact agent topics', async () => {
  const interrupt = vi.fn(async () => undefined);
  const answerSessionInteraction = vi.fn(async () => undefined);
  const subscribe = vi.fn();
  const service = new AgentSessionDataService(
    {
      createClient: async () => ({ interrupt, answerSessionInteraction }),
    } as unknown as IDaemonTransportService,
    { subscribe } as unknown as IDaemonStreamService,
  );
  await service.interruptTurn('agent', 'chat', 'turn');
  expect(interrupt).toHaveBeenCalledWith({
    agentId: 'agent',
    agentSessionId: 'chat',
    turnId: 'turn',
  });
  await service.answerInteraction('agent', 'chat', 'interaction', {
    status: 'declined',
    scope: 'once',
  });
  expect(answerSessionInteraction).toHaveBeenCalledWith({
    agentId: 'agent',
    agentSessionId: 'chat',
    interactionId: 'interaction',
    status: 'declined',
    answer: JSON.stringify({ scope: 'once', answers: {}, msg: '' }),
  });
  const receive = vi.fn();
  service.subscribeSessions(receive);
  service.subscribeSession('chat', receive);
  expect(subscribe.mock.calls.map((call) => call[0])).toEqual([
    'agent-sessions',
    'agent-session:chat',
  ]);
  subscribe.mock.calls[1]?.[1]({ payload: '{}' });
  expect(receive).toHaveBeenCalledWith(expect.objectContaining({ type: 'invalid' }));
  const failure = new Error('closed');
  interrupt.mockRejectedValueOnce(failure);
  await expect(service.interruptTurn('agent', 'chat', 'turn')).rejects.toBe(failure);
  service.dispose();
});

it('loads history and queue with the cursor from a single snapshot request', async () => {
  const data = create(GetSessionDataSchema, {
    session: {
      agentSessionId: 'chat',
      agentId: 'agent',
      source: 'chat',
      provider: 'codex',
      settings: { permissionMode: 'default' },
      createdAt: { seconds: 1n },
      updatedAt: { seconds: 1n },
      lastSeq: 9n,
    },
    lastSeq: 9n,
    queue: { revision: 3n, paused: true, hiddenCount: 1, submissionIds: ['wake'] },
    hasOlderTurns: true,
  });
  const getSession = vi.fn(async () => data);
  const service = new AgentSessionDataService(
    { createClient: async () => ({ getSession }) } as unknown as IDaemonTransportService,
    {} as IDaemonStreamService,
  );
  const signal = new AbortController().signal;
  await expect(service.getSnapshot('agent', 'chat', 20, signal)).resolves.toMatchObject({
    session: { agentSessionId: 'chat' },
    lastSeq: 9,
    hasOlderTurns: true,
    queue: { hiddenCount: 1, submissionIds: ['wake'] },
  });
  expect(getSession).toHaveBeenCalledExactlyOnceWith(
    { agentId: 'agent', agentSessionId: 'chat', turnLimit: 20 },
    { signal },
  );
  service.dispose();
});
