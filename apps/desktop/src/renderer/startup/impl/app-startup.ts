import { getService, type IInstantiationService } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import { logStartupCost, logStartupFailure } from '@batonai/bedrock/launch';
import {
  ILifecycleService,
  type JobContribution,
  LifecyclePhase,
  type LifecycleState,
} from '@batonai/infra';
import { observable, runInAction } from 'mobx';

interface RendererContainer extends IInstantiationService, IDisposable {}

interface AppStartupModel {
  readonly container: IInstantiationService | undefined;
  readonly state: LifecycleState;
}

export class AppStartup implements IDisposable {
  private readonly current = observable.object<{
    container: RendererContainer | undefined;
    state: LifecycleState;
  }>(
    { container: undefined, state: { status: 'starting', phase: undefined } },
    {
      container: observable.ref,
      state: observable.ref,
    },
  );
  readonly model: AppStartupModel = this.current;
  private listener?: IDisposable;

  constructor(
    private readonly createContainer: () => RendererContainer,
    private readonly jobs: readonly JobContribution[],
    private readonly reportCost: boolean,
  ) {}

  start(): void {
    if (this.current.container) {
      return;
    }
    try {
      const container = this.createContainer();
      runInAction(() => {
        this.current.container = container;
        this.current.state = { status: 'starting', phase: undefined };
      });
      const lifecycle = getService(container, ILifecycleService);
      this.listener = lifecycle.onDidChangeState((state) => {
        runInAction(() => {
          this.current.state = state;
        });
        if (state.status === 'failed') {
          logStartupFailure(state.job, state.phase, state.error);
        }
        if (
          this.reportCost &&
          state.status === 'running' &&
          state.phase === LifecyclePhase.Restored
        ) {
          logStartupCost(lifecycle.cost);
        }
      });
      lifecycle.registerJobs(this.jobs);
      void lifecycle.boot().catch((cause: unknown) => {
        if (this.current.container === container) {
          this.fail(cause);
        }
      });
    } catch (cause) {
      this.fail(cause);
    }
  }

  restart(): void {
    try {
      this.dispose();
      this.start();
    } catch (cause) {
      this.fail(cause);
    }
  }

  dispose(): void {
    this.listener?.dispose();
    this.listener = undefined;
    const { container } = this.current;
    runInAction(() => {
      this.current.container = undefined;
    });
    container?.dispose();
  }

  private fail(cause: unknown): void {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    logStartupFailure('renderer-startup', LifecyclePhase.Starting, error);
    runInAction(() => {
      this.current.state = {
        status: 'failed',
        phase: LifecyclePhase.Starting,
        job: 'renderer-startup',
        error,
      };
    });
  }
}
