import { GetInfoResponseSchema } from '@batonai/proto/daemon/v1';
import { create } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { mapDaemonInfo } from './daemon-info-mapper';

it('maps the wire timestamp and PID to frontend metadata', () => {
  const result = mapDaemonInfo(
    create(GetInfoResponseSchema, {
      data: { info: { startedAt: { seconds: 1n, nanos: 2_000_000 }, pid: 42n, version: 'test' } },
    }),
  );
  expect(result).toEqual({ startedAt: new Date(1002), pid: 42, version: 'test' });
});

it('rejects missing timestamps and PIDs outside the safe integer range', () => {
  expect(() => mapDaemonInfo(create(GetInfoResponseSchema))).toThrow(
    'Invalid daemon process information',
  );
  expect(() =>
    mapDaemonInfo(
      create(GetInfoResponseSchema, {
        data: { info: { startedAt: { seconds: 1n }, pid: BigInt(Number.MAX_SAFE_INTEGER) + 1n } },
      }),
    ),
  ).toThrow('Invalid daemon process information');
});
