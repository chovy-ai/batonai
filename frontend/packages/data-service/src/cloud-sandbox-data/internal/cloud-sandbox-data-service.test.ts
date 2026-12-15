import type { ICloudTransportService } from '@batonai/infra';
import { describe, expect, it, vi } from 'vitest';
import { CloudSandboxDataService } from './cloud-sandbox-data-service';

function makeCloud(requestImpl: ICloudTransportService['request']): ICloudTransportService {
  return {
    _serviceBrand: undefined,
    configured: true,
    authenticated: true,
    serverUrl: 'http://101.33.221.22',
    authToken: 'tok',
    request: requestImpl,
    put: vi.fn(),
  };
}

describe('CloudSandboxDataService', () => {
  it('reuses existing active agent sandbox on ensureSandbox', async () => {
    const request = vi.fn().mockResolvedValue({
      sandboxes: [
        { id: 'sb-old', kind: 'agent', state: 'deleted', vendor: 'agent37' },
        { id: 'sb-live', kind: 'agent', state: 'running', status: 'running', vendor: 'agent37' },
      ],
    });
    const service = new CloudSandboxDataService(makeCloud(request));
    const sb = await service.ensureSandbox();
    expect(sb.id).toBe('sb-live');
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('GET', '/v1/sandboxes', undefined, undefined);
  });

  it('creates an agent sandbox when none is active', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({ sandboxes: [] })
      .mockResolvedValueOnce({
        sandbox: { id: 'sb-new', kind: 'agent', state: 'provisioning', vendor: 'agent37' },
      });
    const service = new CloudSandboxDataService(makeCloud(request));
    const sb = await service.ensureSandbox();
    expect(sb.id).toBe('sb-new');
    expect(request).toHaveBeenNthCalledWith(
      2,
      'POST',
      '/v1/sandboxes',
      { kind: 'agent', vendor: 'agent37' },
      undefined,
    );
  });

  it('maps provider auth status and login session', async () => {
    const wire = {
      loggedIn: 'logged_in',
      verificationUrl: 'verification_url',
      oneTimeCode: 'one_time_code',
    } as const;
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        accounts: [
          { provider: 'claude', [wire.loggedIn]: true, account: 'alice@example.com', detail: '' },
          { provider: 'codex', [wire.loggedIn]: false, account: '', detail: 'Not logged in' },
        ],
      })
      .mockResolvedValueOnce({
        session: {
          id: 'login-1',
          provider: 'codex',
          status: 'awaiting_code',
          [wire.verificationUrl]: '\u001b[94mhttps://auth.openai.com/device\u001b[0m',
          [wire.oneTimeCode]: '\u001b[1mABCD-1234\u001b[0m',
        },
      });
    const service = new CloudSandboxDataService(makeCloud(request));
    const accounts = await service.getProviderAuthStatus('sb-1');
    expect(accounts).toHaveLength(2);
    expect(accounts[0]?.loggedIn).toBe(true);
    expect(accounts[0]?.account).toBe('alice@example.com');

    const login = await service.startProviderLogin('sb-1', 'codex');
    expect(login.id).toBe('login-1');
    expect(login.status).toBe('awaiting_code');
    expect(login.verificationUrl).toBe('https://auth.openai.com/device');
    expect(login.oneTimeCode).toBe('ABCD-1234');
  });
});
