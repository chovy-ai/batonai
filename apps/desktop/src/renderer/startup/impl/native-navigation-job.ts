import { makeSafeDisposable } from '@batonai/bedrock/dispose';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IDesktopBridgeService } from '../../desktop-bridge/desktop-bridge.interface';

export class NativeNavigationJob extends LifecycleJob {
  static readonly deps = [IDesktopBridgeService] as const;
  protected readonly _name = 'native-navigation';

  constructor(private readonly bridge: IDesktopBridgeService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this._register(
        makeSafeDisposable(
          this.bridge.onNativeNavigation((destination) => {
            window.location.hash = destination;
          }),
        ),
      );
    }
  }
}
