import { createHash, X509Certificate } from 'node:crypto';
import { type ConnectionOptions, checkServerIdentity } from 'node:tls';
import { Disposable } from '@batonai/bedrock/dispose';
import { type Session, session } from 'electron';
import type { DaemonCertificate, ICertificateService } from '../contract/certificate.interface';

const fingerprintOf = (der: Buffer): string =>
  `sha256/${createHash('sha256').update(der).digest('base64')}`;

export class CertificateService extends Disposable implements ICertificateService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;
  private installed?: Session;

  fingerprint(pem: string): string {
    return fingerprintOf(new X509Certificate(pem).raw);
  }

  install(certificate: DaemonCertificate): void {
    this.validate(certificate);
    const activeSession = session.defaultSession;
    activeSession.setCertificateVerifyProc(({ hostname, certificate: peer }, callback) =>
      callback(hostname === '127.0.0.1' && peer.fingerprint === certificate.certSha256 ? 0 : -3),
    );
    this.installed = activeSession;
  }

  tlsOptions(certificate: DaemonCertificate): ConnectionOptions {
    this.validate(certificate);
    return {
      ca: certificate.certPem,
      // Electron uses BoringSSL. Trust the exact non-CA leaf in this connection's CA list.
      allowPartialTrustChain: true,
      rejectUnauthorized: true,
      checkServerIdentity: (hostname, peer) =>
        checkServerIdentity(hostname, peer) ??
        (hostname === '127.0.0.1' && fingerprintOf(peer.raw) === certificate.certSha256
          ? undefined
          : new Error('Daemon certificate fingerprint mismatch')),
    };
  }

  private validate({ certPem, certSha256 }: DaemonCertificate): void {
    const cert = new X509Certificate(certPem);
    if (
      cert.ca ||
      cert.checkIP('127.0.0.1') !== '127.0.0.1' ||
      fingerprintOf(cert.raw) !== certSha256
    ) {
      throw new Error('Invalid daemon certificate');
    }
  }

  override dispose(): void {
    this.installed?.setCertificateVerifyProc(null);
    this.installed = undefined;
    super.dispose();
  }
}
