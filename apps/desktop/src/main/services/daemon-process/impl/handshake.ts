import type { DaemonConfig } from '../../../../renderer/desktop-bridge/desktop-bridge.interface';
import type { DaemonCertificate } from '../../certificate/certificate.interface';

// Daemon parent-process limits from architecture §9.3.8 and shared/handshake.
export const READY_BUDGET_MS = 30_000;
export const EXIT_BUDGET_MS = 10_000;

interface FatalDaemon {
  reason: string;
  errmsg: string;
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
    !('errmsg' in message) ||
    typeof message.errmsg !== 'string' ||
    !message.errmsg
  ) {
    throw new Error('Invalid daemon fatal handshake');
  }
  return { reason: message.reason, errmsg: message.errmsg };
}

export class DaemonExitError extends Error {
  constructor(
    readonly exitCode: number | null,
    signal: string | null,
    readonly fatal?: FatalDaemon,
    stderr = '',
  ) {
    super(
      fatal
        ? `Daemon failed (${fatal.reason}): ${fatal.errmsg}`
        : `Daemon exited (code=${exitCode}, signal=${signal})${stderr ? `\n${stderr}` : ''}`,
    );
  }
}

export interface ReadyDaemon {
  config: DaemonConfig;
  certificate: DaemonCertificate;
}

export function connection(baseUrl: string, token: string): DaemonConfig {
  return { baseUrl, token, wsUrl: `wss://${new URL(baseUrl).host}/stream` };
}

function attachedURL(value: string): string {
  const url = new URL(value);
  if (
    !/^https:\/\/127\.0\.0\.1:\d+\/?$/.test(value) ||
    url.protocol !== 'https:' ||
    url.hostname !== '127.0.0.1'
  ) {
    throw new Error('Daemon connection must use an HTTPS loopback address with a port');
  }
  return url.origin;
}

export function parseAttachment(text: string): {
  config: DaemonConfig;
  certPath: string;
  certSha256: string;
} {
  const value: unknown = JSON.parse(text);
  if (
    !value ||
    typeof value !== 'object' ||
    !('schema' in value) ||
    value.schema !== 1 ||
    !('baseUrl' in value) ||
    typeof value.baseUrl !== 'string' ||
    !('token' in value) ||
    typeof value.token !== 'string' ||
    !value.token ||
    !('certPath' in value) ||
    typeof value.certPath !== 'string' ||
    !value.certPath ||
    !('certSha256' in value) ||
    typeof value.certSha256 !== 'string' ||
    !value.certSha256
  ) {
    throw new Error('Invalid daemon connection metadata');
  }
  const config = connection(attachedURL(value.baseUrl), value.token);
  if (!('wsUrl' in value) || value.wsUrl !== config.wsUrl) {
    throw new Error('Invalid daemon stream endpoint');
  }
  return { config, certPath: value.certPath, certSha256: value.certSha256 };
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
    !('certSha256' in message) ||
    typeof message.certSha256 !== 'string' ||
    !('certPem' in message) ||
    typeof message.certPem !== 'string' ||
    fingerprint(message.certPem) !== message.certSha256
  ) {
    throw new Error('Invalid daemon ready handshake');
  }
  return {
    version: message.version,
    config: connection(`https://127.0.0.1:${message.port}`, token),
    certificate: { certPem: message.certPem, certSha256: message.certSha256 },
  };
}
