import { readFile, stat } from 'node:fs/promises';
import { request } from 'node:https';
import { Disposable } from '@batonai/bedrock/dispose';
import type { DaemonEndpoint } from '../../../../renderer/desktop-bridge/contract/desktop-bridge.interface';
import {
  type DaemonCertificate,
  ICertificateService,
} from '../../certificate/contract/certificate.interface';
import { parseEndpoint, type ReadyDaemon } from './handshake';

export class AttachManager extends Disposable {
  static readonly deps = [ICertificateService] as const;

  constructor(private readonly certificates: ICertificateService) {
    super();
  }

  async attach(file: string, signal: AbortSignal): Promise<ReadyDaemon & { version: string }> {
    const info = await stat(file);
    if (
      !info.isFile() ||
      (info.mode & 0o077) !== 0 ||
      (process.getuid && info.uid !== process.getuid())
    ) {
      throw new Error('Daemon endpoint metadata must be an owner-only file');
    }
    const { endpoint, certPath, certSha256 } = parseEndpoint(
      await readFile(file, { encoding: 'utf8', signal }),
    );
    const certPem = await readFile(certPath, { encoding: 'utf8', signal });
    const certificate = { certPem, certSha256: this.certificates.fingerprint(certPem) };
    if (certificate.certSha256 !== certSha256) {
      throw new Error('Attached daemon certificate fingerprint mismatch');
    }
    const version = await this.getAttachedVersion(endpoint, certificate, signal);
    signal.throwIfAborted();
    return { endpoint, certificate, version };
  }

  private getAttachedVersion(
    endpoint: DaemonEndpoint,
    certificate: DaemonCertificate,
    signal: AbortSignal,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const req = request(
        `${endpoint.baseUrl}/batonai.daemon.v1.DaemonService/GetInfo`,
        {
          ...this.certificates.tlsOptions(certificate),
          method: 'POST',
          signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
          headers: {
            Authorization: `Bearer ${endpoint.token}`,
            'Content-Type': 'application/json',
            'Connect-Protocol-Version': '1',
          },
        },
        (response) => {
          if (response.statusCode !== 200) {
            response.resume();
            reject(new Error(`Attached daemon GetInfo returned HTTP ${response.statusCode}`));
            return;
          }
          response.setEncoding('utf8');
          let body = '';
          response.on('data', (chunk: string) => {
            body += chunk;
            if (body.length > 65_536) {
              req.destroy(new Error('Attached daemon response is too large'));
            }
          });
          response.once('error', reject);
          response.once('end', () => {
            try {
              resolve(parseAttachedVersion(body));
            } catch (error) {
              reject(error);
            }
          });
        },
      );
      req.once('error', reject);
      req.end('{}');
    });
  }
}

function parseAttachedVersion(body: string): string {
  const envelope: {
    code?: unknown;
    msg?: unknown;
    data?: { info?: { version?: unknown } };
  } | null = JSON.parse(body);
  if (typeof envelope?.code !== 'number') {
    throw new Error('Invalid metadata from attached daemon');
  }
  if (envelope.code !== 0) {
    const detail = typeof envelope.msg === 'string' ? `: ${envelope.msg}` : '';
    throw new Error(`Attached daemon GetInfo failed${detail}`);
  }
  const version = envelope.data?.info?.version;
  if (typeof version !== 'string') {
    throw new Error('Invalid metadata from attached daemon');
  }
  return version;
}
