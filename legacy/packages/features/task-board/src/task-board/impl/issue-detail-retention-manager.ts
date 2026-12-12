import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, type IDisposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import type { Issue, IssueTask } from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { observable, runInAction } from 'mobx';
import { IssueDetailManager } from './issue-detail-manager';

const MAX_INACTIVE_DETAILS = 20;

interface RetainedDetail {
  readonly manager: IssueDetailManager;
  holds: number;
}

export class IssueDetailRetentionManager extends Disposable {
  static readonly deps = [IInstantiationService, IDaemonStreamService] as const;
  private readonly entries = observable.map<string, RetainedDetail>({}, { deep: false });
  private readonly inactive = new Set<string>();

  constructor(
    private readonly onIssueUpdated: (issue: Issue) => void,
    private readonly onTaskUpdated: (task: IssueTask) => void,
    private readonly instantiation: IInstantiationService,
    stream: IDaemonStreamService,
  ) {
    super();
    this._register(
      stream.onResync(async () => {
        for (const { holds, manager } of this.entries.values()) {
          if (holds > 0) {
            void manager.refresh();
          }
        }
      }),
    );
  }

  get(issueId: string): IssueDetailManager | undefined {
    return this.entries.get(issueId)?.manager;
  }

  isHeld(issueId: string): boolean {
    return (this.entries.get(issueId)?.holds ?? 0) > 0;
  }

  open(issueId: string): IDisposable {
    let entry = this.entries.get(issueId);
    if (!entry) {
      const manager = this._register(
        this.instantiation.createInstance(
          IssueDetailManager,
          issueId,
          this.onIssueUpdated,
          this.onTaskUpdated,
        ),
      );
      entry = { manager, holds: 0 };
      const created = entry;
      runInAction(() => {
        this.entries.set(issueId, created);
      });
    }
    this.inactive.delete(issueId);
    if (entry.holds++ === 0) {
      entry.manager.start();
    }
    return makeSafeDisposable(() => this.release(issueId, entry));
  }

  remove(issueId: string): void {
    const entry = this.entries.get(issueId);
    if (entry) {
      runInAction(() => {
        this.entries.delete(issueId);
      });
      this.inactive.delete(issueId);
      this._store.delete(entry.manager);
    }
  }

  syncIssue(issue: Issue): void {
    for (const { manager } of this.entries.values()) {
      manager.syncExternalIssue(issue);
    }
  }

  syncIssueDeleted(issueId: string): void {
    this.remove(issueId);
    for (const { manager } of this.entries.values()) {
      manager.syncExternalIssueDeleted(issueId);
    }
  }

  private release(issueId: string, entry: RetainedDetail): void {
    if (this.entries.get(issueId) !== entry || --entry.holds > 0) {
      return;
    }
    entry.manager.stop();
    this.inactive.add(issueId);
    if (this.inactive.size > MAX_INACTIVE_DETAILS) {
      const oldest = this.inactive.values().next().value;
      if (oldest !== undefined) {
        this.remove(oldest);
      }
    }
  }

  override dispose(): void {
    runInAction(() => {
      this.entries.clear();
    });
    this.inactive.clear();
    super.dispose();
  }
}
