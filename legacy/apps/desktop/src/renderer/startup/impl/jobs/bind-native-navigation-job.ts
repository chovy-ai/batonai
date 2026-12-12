import { makeSafeDisposable } from '@batonai/bedrock/dispose';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IDesktopBridgeService } from '../../../desktop-bridge/desktop-bridge.interface';
import { IUiConfigurationService } from '../../../ui-configuration/ui-configuration.interface';

export class BindNativeNavigationJob extends LifecycleJob {
  static readonly deps = [IDesktopBridgeService, IUiConfigurationService] as const;
  protected readonly _name = 'bind-native-navigation';

  constructor(
    private readonly bridge: IDesktopBridgeService,
    private readonly configuration: IUiConfigurationService,
  ) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this._register(
        makeSafeDisposable(
          this.bridge.onNativeNavigation((destination) => {
            this.configuration.openNativePath(destination);
          }),
        ),
      );
    }
  }
}
