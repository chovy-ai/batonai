import type { IDaemonStreamService, IDaemonTransportService } from '@batonai/infra';
import { DelegationService, GetTasksDataSchema } from '@batonai/proto/daemon/v1/delegation';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { DelegationDataService } from './delegation-data-service';

it('uses renderer RPC authentication, serializes answers and propagates transport failures', async () => {
  const getTasks = vi.fn(async () => create(GetTasksDataSchema));
  const answerQuestion = vi.fn(async (_input: { answers: string }) => undefined);
  const answerApproval = vi.fn(async () => undefined);
  const createClient = vi.fn(async () => ({ getTasks, answerQuestion, answerApproval }));
  const transport = { createClient } as unknown as IDaemonTransportService;
  const subscribe = vi.fn();
  const stream = { subscribe } as unknown as IDaemonStreamService;
  const service = new DelegationDataService(transport, stream);
  const signal = new AbortController().signal;
  await expect(service.getTasks(['task'], signal)).resolves.toEqual([]);
  expect(createClient).toHaveBeenCalledWith(DelegationService);
  expect(getTasks).toHaveBeenCalledWith({ taskIds: ['task'] }, { signal });
  await service.answerQuestion('task', 'question', {
    status: 'answered',
    answers: { choice: ['yes'] },
  });
  expect(JSON.parse(answerQuestion.mock.calls[0]?.[0]?.answers ?? '{}')).toMatchObject({
    answers: { choice: ['yes'] },
  });
  await service.answerApproval('task', 'approval', 'approved', 'parent_session');
  expect(answerApproval).toHaveBeenCalledWith({
    taskId: 'task',
    interactionId: 'approval',
    status: 'approved',
    scope: 'parent_session',
  });
  const failure = new Error('offline');
  getTasks.mockRejectedValueOnce(failure);
  await expect(service.getTasks(['task'])).rejects.toBe(failure);
  const receive = vi.fn();
  service.subscribe(receive);
  const callback = subscribe.mock.calls[0]?.[1];
  callback({ payload: '{' });
  expect(receive).toHaveBeenCalledWith(expect.objectContaining({ type: 'invalid' }));
  service.dispose();
});
