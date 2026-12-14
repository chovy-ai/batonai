import type { IInstantiationService } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { LifecycleState } from '@batonai/infra';

export interface StartupView extends IDisposable {
  showStarting(): void;
  render(container: IInstantiationService): void;
  showFailure(state: Extract<LifecycleState, { status: 'failed' }>, retry: () => void): void;
}
