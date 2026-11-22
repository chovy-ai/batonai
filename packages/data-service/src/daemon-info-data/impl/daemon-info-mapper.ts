import type { GetInfoData } from '@batonai/proto/daemon/v1';
import { type DaemonInfo, DaemonInfoDataError } from '../daemon-info-data.interface';

export function mapDaemonInfo(data: GetInfoData | undefined): DaemonInfo {
  const info = data?.info;
  if (!info) {
    throw new DaemonInfoDataError('invalid-response', 'Invalid daemon process information');
  }
  const { hostname, pid, startedAt, version } = info;
  const timestamp = startedAt && new Date(Number(startedAt.seconds) * 1000 + startedAt.nanos / 1e6);
  if (
    !timestamp ||
    !Number.isFinite(timestamp.getTime()) ||
    pid < 0n ||
    pid > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new DaemonInfoDataError('invalid-response', 'Invalid daemon process information');
  }
  return { hostname, version, pid: Number(pid), startedAt: timestamp };
}
