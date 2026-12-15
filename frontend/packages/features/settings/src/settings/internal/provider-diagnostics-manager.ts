import { Disposable } from '@batonai/bedrock/dispose';
import {
  ICloudSandboxDataService,
  IGithubAuthDataService,
  IProviderDataService,
  type Provider,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type { SettingsModel } from './settings-model';

const LOGIN_POLL_MS = 2_000;

export class ProviderDiagnosticsManager extends Disposable {
  static readonly deps = [
    IProviderDataService,
    IGithubAuthDataService,
    ICloudSandboxDataService,
  ] as const;

  private loginPollTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly state: SettingsModel,
    private readonly providerData: IProviderDataService,
    private readonly githubAuthData: IGithubAuthDataService,
    private readonly cloudSandbox: ICloudSandboxDataService,
  ) {
    super();
    runInAction(() => {
      this.state.cloudSandboxConfigured = cloudSandbox.configured;
    });
  }

  override dispose(): void {
    this.stopLoginPolling();
    super.dispose();
  }

  async refreshProviders(): Promise<void> {
    runInAction(() => {
      this.state.providersLoading = true;
      this.state.providersError = undefined;
      this.state.cloudSandboxConfigured = Boolean(this.cloudSandbox?.configured);
    });
    try {
      if (this.cloudSandbox?.configured) {
        const sandbox = await this.cloudSandbox.ensureSandbox();
        runInAction(() => {
          this.state.sandbox = sandbox;
        });
      }
      const providers = await this.providerData.listProviders();
      runInAction(() => {
        this.state.providers = providers;
        this.state.providersLoading = false;
      });
    } catch (error) {
      runInAction(() => {
        this.state.providersLoading = false;
        this.state.providersError = error instanceof Error ? error.message : String(error);
      });
    }
  }

  async startProviderLogin(provider: Provider): Promise<void> {
    if (!this.cloudSandbox?.configured) {
      return;
    }
    this.stopLoginPolling();
    runInAction(() => {
      this.state.providerLoginLoading = true;
      this.state.providerLoginError = undefined;
    });
    try {
      const sandbox = await this.cloudSandbox.ensureSandbox();
      const session = await this.cloudSandbox.startProviderLogin(sandbox.id, provider);
      runInAction(() => {
        this.state.sandbox = sandbox;
        this.state.providerLogin = session;
        this.state.providerLoginLoading = false;
      });
      if (session.status === 'pending' || session.status === 'awaiting_code') {
        this.startLoginPolling(sandbox.id, session.id);
      } else if (session.status === 'completed') {
        await this.refreshProviders();
      }
    } catch (error) {
      runInAction(() => {
        this.state.providerLoginLoading = false;
        this.state.providerLoginError = error instanceof Error ? error.message : String(error);
      });
    }
  }

  async submitProviderAuthCode(code: string): Promise<void> {
    const sandbox = this.state.sandbox;
    const login = this.state.providerLogin;
    const trimmed = code.trim();
    if (!this.cloudSandbox?.configured || !sandbox || !login || !trimmed) {
      return;
    }
    runInAction(() => {
      this.state.providerLoginLoading = true;
      this.state.providerLoginError = undefined;
    });
    try {
      const updated = await this.cloudSandbox.submitProviderAuthCode(sandbox.id, login.id, trimmed);
      runInAction(() => {
        this.state.providerLogin = updated;
        this.state.providerLoginLoading = false;
      });
      if (updated.status === 'completed') {
        this.stopLoginPolling();
        await this.refreshProviders();
      }
    } catch (error) {
      runInAction(() => {
        this.state.providerLoginLoading = false;
        this.state.providerLoginError = error instanceof Error ? error.message : String(error);
      });
    }
  }

  async cancelProviderLogin(): Promise<void> {
    const sandbox = this.state.sandbox;
    const login = this.state.providerLogin;
    this.stopLoginPolling();
    runInAction(() => {
      this.state.providerLogin = undefined;
      this.state.providerLoginError = undefined;
      this.state.providerLoginLoading = false;
    });
    if (this.cloudSandbox?.configured && sandbox && login) {
      try {
        await this.cloudSandbox.cancelProviderLogin(sandbox.id, login.id);
      } catch {
        // Best-effort cancellation on the sandbox.
      }
    }
  }

  async logoutProvider(provider: Provider): Promise<void> {
    if (!this.cloudSandbox?.configured) {
      return;
    }
    runInAction(() => {
      this.state.providersLoading = true;
      this.state.providersError = undefined;
    });
    try {
      const sandbox = await this.cloudSandbox.ensureSandbox();
      await this.cloudSandbox.logoutProvider(sandbox.id, provider);
      await this.refreshProviders();
    } catch (error) {
      runInAction(() => {
        this.state.providersLoading = false;
        this.state.providersError = error instanceof Error ? error.message : String(error);
      });
    }
  }

  async refreshGithubAuth(): Promise<void> {
    try {
      const status = await this.githubAuthData.getStatus();
      runInAction(() => {
        this.state.githubAuth = status;
      });
    } catch {
      // Optional diagnostic status; keep previous snapshot when unavailable.
    }
  }

  private startLoginPolling(sandboxId: string, loginId: string): void {
    this.stopLoginPolling();
    this.loginPollTimer = setInterval(() => {
      if (!this.cloudSandbox) {
        return;
      }
      void this.cloudSandbox
        .getProviderLoginSession(sandboxId, loginId)
        .then((session) => {
          runInAction(() => {
            this.state.providerLogin = session;
          });
          if (
            session.status === 'completed' ||
            session.status === 'failed' ||
            session.status === 'cancelled'
          ) {
            this.stopLoginPolling();
            if (session.status === 'completed') {
              void this.refreshProviders();
            }
          }
        })
        .catch(() => undefined);
    }, LOGIN_POLL_MS);
  }

  private stopLoginPolling(): void {
    if (this.loginPollTimer !== undefined) {
      clearInterval(this.loginPollTimer);
      this.loginPollTimer = undefined;
    }
  }
}
