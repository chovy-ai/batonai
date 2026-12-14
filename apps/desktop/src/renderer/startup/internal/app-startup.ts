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
import type { StartupView } from '../startup-view';
import { AppRenderJob } from './jobs/app-render-job';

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
  private view?: StartupView;
  private readonly retry = () => this.restart();

  constructor(
    private readonly createContainer: () => RendererContainer,
    private readonly jobs: readonly JobContribution[],
    private readonly reportCost: boolean,
    private readonly createView?: () => StartupView,
  ) {}

  start(): void {
    if (this.current.container || this.view) {
      return;
    }
    try {
      const view = this.createView?.();
      this.view = view;
      view?.showStarting();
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
          this.showFailure(state);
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
      if (view) {
        lifecycle.addJob(new AppRenderJob(() => view.render(container)));
      }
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
    const view = this.view;
    this.view = undefined;
    runInAction(() => {
      this.current.container = undefined;
    });
    try {
      view?.dispose();
    } finally {
      container?.dispose();
    }
  }

  private fail(cause: unknown): void {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    const state = {
      status: 'failed',
      phase: LifecyclePhase.Starting,
      job: 'renderer-startup',
      error,
    } as const;
    runInAction(() => {
      this.current.state = state;
    });
    this.showFailure(state);
  }

  private showFailure(state: Extract<LifecycleState, { status: 'failed' }>): void {
    logStartupFailure(state.job, state.phase, state.error);
    this.view?.showFailure(state, this.retry);
  }
}
