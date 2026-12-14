import { homedir } from 'node:os';
import { join } from 'node:path';
import type { DaemonEndpoint } from '../../../../renderer/desktop-bridge/contract/desktop-bridge.interface';
import type { DaemonCertificate } from '../../certificate/contract/certificate.interface';

// Daemon parent-process limits from architecture §9.3.8 and shared/handshake.
export const READY_BUDGET_MS = 30_000;
export const EXIT_BUDGET_MS = 10_000;

interface FatalDaemon {
  reason: string;
  msg: string;
}

export function parseFatal(line: string): FatalDaemon | undefined {
  const message: unknown = JSON.parse(line);
  if (
    typeof message !== 'object' ||
    !message ||
    !('event' in message) ||
    message.event !== 'fatal'
  ) {
    return undefined;
  }
  if (
    !('reason' in message) ||
    typeof message.reason !== 'string' ||
    !message.reason ||
    !('msg' in message) ||
    typeof message.msg !== 'string' ||
    !message.msg
  ) {
    throw new Error('Invalid daemon fatal handshake');
  }
  return { reason: message.reason, msg: message.msg };
}

// User-facing guidance for each fatal reason in architecture §9.3.16.
const FATAL_HINTS: ReadonlyMap<string, string> = new Map([
  [
    'config_invalid',
    'The daemon settings are invalid. Check daemon.json in the BatonAI data folder.',
  ],
  [
    'home_locked',
    'Another BatonAI daemon is using the data folder. Quit the other copy and try again.',
  ],
  [
    'home_unavailable',
    'The BatonAI data folder cannot be created or written. Check its permissions and free disk space.',
  ],
  ['listen_failed', 'The daemon could not open its local network port.'],
  ['tls_unavailable', "The daemon's local certificate could not be loaded or created."],
  ['backup_failed', 'The database could not be backed up before upgrading. Check free disk space.'],
  ['startup_timeout', 'The daemon took too long to start.'],
  [
    'process_supervisor_unavailable',
    'The daemon could not start the helper that manages its child processes.',
  ],
  [
    'db_newer_than_app',
    'The data was saved by a newer version of BatonAI. Install the newer version to continue.',
  ],
  ['db_corrupted', 'The BatonAI database is damaged. Backups are kept in data/backups.'],
  ['migration_failed', 'Upgrading the database failed. Backups are kept in data/backups.'],
  ['runtime_unrecoverable', 'The daemon stopped after an unrecoverable error.'],
]);

/** Daemon log directory for the channel this build launches: release when packaged (§9.3.11). */
export function daemonLogDirectory(packaged: boolean): string {
  return join(homedir(), packaged ? '.baton' : '.baton-dev', 'logs');
}

export class DaemonExitError extends Error {
  constructor(
    readonly exitCode: number | null,
    signal: string | null,
    readonly fatal?: FatalDaemon,
    stderr = '',
    logDirectory?: string,
  ) {
    const summary = fatal
      ? `${FATAL_HINTS.get(fatal.reason) ?? 'The daemon failed.'}\n\nDaemon failed (${fatal.reason}): ${fatal.msg}`
      : `Daemon exited (code=${exitCode}, signal=${signal})${stderr ? `\n${stderr}` : ''}`;
    super(logDirectory ? `${summary}\n\nLogs: ${logDirectory}` : summary);
  }
}

export interface ReadyDaemon {
  endpoint: DaemonEndpoint;
  certificate: DaemonCertificate;
}

function daemonEndpoint(baseUrl: string, token: string): DaemonEndpoint {
  return { baseUrl, token, wsUrl: `wss://${new URL(baseUrl).host}/stream` };
}

function attachedURL(value: string): string {
  const url = new URL(value);
  if (
    !/^https:\/\/127\.0\.0\.1:\d+\/?$/.test(value) ||
    url.protocol !== 'https:' ||
    url.hostname !== '127.0.0.1'
  ) {
    throw new Error('Daemon endpoint must use an HTTPS loopback address with a port');
  }
  return url.origin;
}

export function parseEndpoint(text: string): {
  endpoint: DaemonEndpoint;
  certPath: string;
  certSha256: string;
} {
  const value: unknown = JSON.parse(text);
  if (
    !value ||
    typeof value !== 'object' ||
    !('schema' in value) ||
    value.schema !== 2 ||
    !('base_url' in value) ||
    typeof value.base_url !== 'string' ||
    !('token' in value) ||
    typeof value.token !== 'string' ||
    !value.token ||
    !('cert_path' in value) ||
    typeof value.cert_path !== 'string' ||
    !value.cert_path ||
    !('cert_sha256' in value) ||
    typeof value.cert_sha256 !== 'string' ||
    !value.cert_sha256
  ) {
    throw new Error('Invalid daemon endpoint metadata');
  }
  const endpoint = daemonEndpoint(attachedURL(value.base_url), value.token);
  if (!('ws_url' in value) || value.ws_url !== endpoint.wsUrl) {
    throw new Error('Invalid daemon stream endpoint');
  }
  return { endpoint, certPath: value.cert_path, certSha256: value.cert_sha256 };
}

export function parseReady(
  line: string,
  pid: number | undefined,
  token: string,
  fingerprint: (pem: string) => string,
): ReadyDaemon & { version: string } {
  const message: unknown = JSON.parse(line);
  if (
    typeof message !== 'object' ||
    !message ||
    !('event' in message) ||
    message.event !== 'ready' ||
    !('port' in message) ||
    typeof message.port !== 'number' ||
    !Number.isInteger(message.port) ||
    message.port < 1 ||
    message.port > 65535 ||
    !('pid' in message) ||
    message.pid !== pid ||
    !('version' in message) ||
    typeof message.version !== 'string' ||
    !message.version ||
    !('cert_sha256' in message) ||
    typeof message.cert_sha256 !== 'string' ||
    !('cert_pem' in message) ||
    typeof message.cert_pem !== 'string' ||
    fingerprint(message.cert_pem) !== message.cert_sha256
  ) {
    throw new Error('Invalid daemon ready handshake');
  }
  return {
    version: message.version,
    endpoint: daemonEndpoint(`https://127.0.0.1:${message.port}`, token),
    certificate: { certPem: message.cert_pem, certSha256: message.cert_sha256 },
  };
}
