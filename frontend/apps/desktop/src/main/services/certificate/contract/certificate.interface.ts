import type { ConnectionOptions } from 'node:tls';
import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface DaemonCertificate {
  readonly certPem: string;
  readonly certSha256: string;
}

/** Keeps daemon trust scoped to Electron's session and the main process's individual TLS connections. */
export interface ICertificateService extends BrandedService {
  /** Computes the SHA-256 fingerprint of a public PEM certificate; throws on invalid data. */
  fingerprint(pem: string): string;
  /** Installs certificate verification on the default session after Electron is ready. */
  install(certificate: DaemonCertificate): void;
  /** Returns Node TLS options that validate and pin this certificate before an HTTP request is sent. */
  tlsOptions(certificate: DaemonCertificate): ConnectionOptions;
  dispose(): void;
}
export const ICertificateService = createServiceId<ICertificateService>()('certificateService');
