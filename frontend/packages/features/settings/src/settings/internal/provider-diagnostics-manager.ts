import { Disposable } from '@batonai/bedrock/dispose';
import { IGithubAuthDataService, IProviderDataService } from '@batonai/data-service';
import { runInAction } from 'mobx';
import type { SettingsModel } from './settings-model';

export class ProviderDiagnosticsManager extends Disposable {
  static readonly deps = [IProviderDataService, IGithubAuthDataService] as const;

  constructor(
    private readonly state: SettingsModel,
    private readonly providerData: IProviderDataService,
    private readonly githubAuthData: IGithubAuthDataService,
  ) {
    super();
  }

  async refreshProviders(): Promise<void> {
    runInAction(() => {
      this.state.providersLoading = true;
      this.state.providersError = undefined;
    });
    try {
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
}
