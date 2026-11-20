import type { GetInfoResponse } from '@batonai/proto/daemon/v1';
import { type DaemonInfo, DaemonInfoDataError } from '../daemon-info-data.interface';

export function mapDaemonInfo(response: GetInfoResponse): DaemonInfo {
  const info = response.data?.info;
  if (!info) {
    throw new DaemonInfoDataError('invalid-response', 'Invalid daemon process information');
  }
  const { pid, startedAt, version } = info;
  const timestamp = startedAt && new Date(Number(startedAt.seconds) * 1000 + startedAt.nanos / 1e6);
  if (
    !timestamp ||
    !Number.isFinite(timestamp.getTime()) ||
    pid < 0n ||
    pid > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new DaemonInfoDataError('invalid-response', 'Invalid daemon process information');
  }
  return { version, pid: Number(pid), startedAt: timestamp };
}

export function mapDaemonInfoError(cause: unknown): DaemonInfoDataError {
  if (cause instanceof DaemonInfoDataError) {
    return cause;
  }
  const message = cause instanceof Error ? cause.message : String(cause);
  return new DaemonInfoDataError('request-failed', message, { cause });
}
