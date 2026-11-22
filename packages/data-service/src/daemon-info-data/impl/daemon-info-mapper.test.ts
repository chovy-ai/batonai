import { GetInfoDataSchema } from '@batonai/proto/daemon/v1';
import { create } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { mapDaemonInfo } from './daemon-info-mapper';

it('maps the wire timestamp and PID to frontend metadata', () => {
  const result = mapDaemonInfo(
    create(GetInfoDataSchema, {
      info: {
        startedAt: { seconds: 1n, nanos: 2_000_000 },
        pid: 42n,
        version: 'test',
        hostname: 'baton-dev',
      },
    }),
  );
  expect(result).toEqual({
    startedAt: new Date(1002),
    pid: 42,
    version: 'test',
    hostname: 'baton-dev',
  });
});

it('rejects missing info, missing timestamps, and unsafe PIDs', () => {
  expect(() => mapDaemonInfo(undefined)).toThrow('Invalid daemon process information');
  expect(() => mapDaemonInfo(create(GetInfoDataSchema))).toThrow(
    'Invalid daemon process information',
  );
  expect(() => mapDaemonInfo(create(GetInfoDataSchema, { info: { pid: 42n } }))).toThrow(
    'Invalid daemon process information',
  );
  expect(() =>
    mapDaemonInfo(
      create(GetInfoDataSchema, {
        info: { startedAt: { seconds: 1n }, pid: BigInt(Number.MAX_SAFE_INTEGER) + 1n },
      }),
    ),
  ).toThrow('Invalid daemon process information');
});
