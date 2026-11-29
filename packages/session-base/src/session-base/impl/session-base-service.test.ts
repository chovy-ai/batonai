import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { EmptyDispose } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import { IFileDataService } from '@batonai/data-service';
import { type DaemonStreamStatus, IDaemonStreamService } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { envelope, turn } from '../../test-support/session-fixture.test';
import {
  ISessionBaseService,
  type ISessionSource,
  type SessionPush,
} from '../session-base.interface';
import { SessionBaseService } from './session-base-service';

function harness() {
  const status = new Emitter<[DaemonStreamStatus]>();
  const registry = new ServiceRegistry()
    .registerInstance(IDaemonStreamService, {
      _serviceBrand: undefined,
      status: 'connected',
      onDidChangeStatus: status.event,
      start: () => {},
      onResync: () => EmptyDispose,
      subscribe: () => ({ ...EmptyDispose, ready: Promise.resolve(true) }),
      dispose: () => status.dispose(),
    })
    .registerInstance(IFileDataService, {
      _serviceBrand: undefined,
      upload: vi.fn(),
      importFile: vi.fn(),
      fileUrl: vi.fn(),
      readFile: vi.fn(),
      readImage: vi.fn(),
    })
    .register(ISessionBaseService, SessionBaseService);
  const container = new InstantiationService(registry);
  return { container, service: getService(container, ISessionBaseService) };
}
function source() {
  return {
    load: vi.fn().mockResolvedValue({ turns: [], hasOlderTurns: false, lastSeq: 0 }),
    listTurns: vi.fn(),
    listEvents: vi.fn().mockResolvedValue({ events: [], lastSeq: 0 }),
    subscribe: vi.fn<ISessionSource['subscribe']>(() => ({
      ready: Promise.resolve(true),
      dispose: vi.fn(),
    })),
    answerInteraction: vi.fn(),
    describeError: (error: unknown) => ({ message: String(error) }),
  } satisfies ISessionSource;
}
it('shares holds, suspends without losing the model and catches up when reopened', async () => {
  const { container, service } = harness();
  const data = source();
  const first = service.open('a', { source: data });
  const second = service.open('a', { source: source() });
  await service.ready('a');
  const model = service.session('a');
  expect(data.load).toHaveBeenCalledTimes(1);
  expect(data.subscribe).toHaveBeenCalledTimes(1);
  first.dispose();
  expect(data.subscribe.mock.results[0]?.value.dispose).not.toHaveBeenCalled();
  second.dispose();
  expect(data.subscribe.mock.results[0]?.value.dispose).toHaveBeenCalledOnce();
  expect(service.session('a')).toBe(model);
  const third = service.open('a', { source: data });
  await service.ready('a');
  expect(data.load).toHaveBeenCalledTimes(1);
  expect(data.listEvents).toHaveBeenCalled();
  service.destroy('a');
  expect(service.session('a')).toBeUndefined();
  third.dispose();
  container.dispose();
});
it('ignores commands for absent capabilities and missing instances', async () => {
  const { container, service } = harness();
  const data = source();
  service.open('a', { source: data });
  await service.ready('a');
  expect(service.send('a', { text: 'test', files: [], paths: [] })).toBe(false);
  service.interrupt('a');
  expect(await service.replaceQueued('a', 's', { text: '', files: [], paths: [] }, 1)).toBe(false);
  expect(await service.readTurnNavigation('a', {})).toBeUndefined();
  service.retry('missing');
  container.dispose();
});

it('keeps two sources independent and fills a push gap before applying later events', async () => {
  const { container, service } = harness();
  const a = source(),
    b = source();
  let receiveA: ((push: SessionPush) => void) | undefined;
  let receiveB: ((push: SessionPush) => void) | undefined;
  a.subscribe.mockImplementation((receive) => {
    receiveA = receive;
    return { ready: Promise.resolve(true), dispose: vi.fn() };
  });
  b.subscribe.mockImplementation((receive) => {
    receiveB = receive;
    return { ready: Promise.resolve(true), dispose: vi.fn() };
  });
  service.open('a', { source: a });
  service.open('b', { source: b });
  await Promise.all([service.ready('a'), service.ready('b')]);
  const event = (seq: number) => ({
    ...envelope(seq),
    type: 'turn.started' as const,
    payload: { ...turn, turnId: `t${seq}`, index: seq },
  });
  a.listEvents.mockResolvedValueOnce({ events: [event(1), event(2)], lastSeq: 2 });
  receiveA?.({ fromSeq: 2, toSeq: 2, events: [event(2)] });
  await service.ready('a');
  expect(a.listEvents).toHaveBeenCalledWith(0, 500, expect.any(AbortSignal));
  expect(service.session('a')?.turnIds).toEqual(['t1', 't2']);
  expect(service.session('b')?.turnIds).toEqual([]);
  receiveB?.({ fromSeq: 1, toSeq: 1, events: [event(1)] });
  expect(service.session('b')?.seq).toBe(1);
  service.destroy('a');
  receiveA?.({ fromSeq: 3, toSeq: 3, events: [event(3)] });
  expect(service.session('a')).toBeUndefined();
  container.dispose();
});
it('does not accept a send or call its endpoint when saving the outbox fails', async () => {
  const { container, service } = harness();
  const submit = vi.fn();
  const writeOutbox = vi.fn(() => {
    throw new Error('disk full');
  });
  service.open('a', { source: { ...source(), sending: { submit, writeOutbox } } });
  await service.ready('a');
  expect(
    service.send('a', { text: 'keep input', files: [], paths: [] }, 'send', 'request', true),
  ).toBe(false);
  expect(submit).not.toHaveBeenCalled();
  expect(service.session('a')?.pending.size).toBe(0);
  expect(service.session('a')?.commandError?.message).toContain('disk full');
  container.dispose();
});
it('retains slot registrations for other mounted views and clears them on destroy', () => {
  const { container, service } = harness();
  service.open('a', { source: source() });
  const slots = {};
  const one = service.registerSlots('a', slots);
  const two = service.registerSlots('a', slots);
  one.dispose();
  expect(service.slots('a')).toBe(slots);
  two.dispose();
  expect(service.slots('a')).not.toBe(slots);
  service.registerSlots('a', slots);
  service.destroy('a');
  expect(service.slots('a')).not.toBe(slots);
  container.dispose();
});

it('does not overwrite an outbox that could not be read', async () => {
  const { container, service } = harness();
  const data = source();
  const writeOutbox = vi.fn();
  const submit = vi.fn();
  service.open('unread', {
    source: {
      ...data,
      sending: {
        submit,
        writeOutbox,
        readOutbox: () => {
          throw new Error('storage unavailable');
        },
      },
    },
  });
  await service.ready('unread');
  expect(
    service.send('unread', { text: 'preserve input', files: [], paths: [] }, 'send', 'new', true),
  ).toBe(false);
  expect(writeOutbox).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  expect(service.session('unread')?.pending.size).toBe(0);
  expect(service.session('unread')?.commandError?.message).toContain('storage unavailable');
  container.dispose();
});
