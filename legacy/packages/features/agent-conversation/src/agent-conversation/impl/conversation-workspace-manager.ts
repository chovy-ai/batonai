import { Disposable } from '@batonai/bedrock/dispose';
import { IAgentConversationDataService } from '@batonai/data-service';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { type WorkspaceResource, workspaceResourceKey } from '../agent-conversation.interface';
import { ConversationWorkspaceModel } from './conversation-workspace-model';

export class ConversationWorkspaceManager extends Disposable {
  static readonly deps = [IAgentConversationDataService] as const;
  readonly model = new ConversationWorkspaceModel();
  private cwd?: string;
  private reads = new AbortController();

  constructor(
    private readonly id: string,
    private readonly data: IAgentConversationDataService,
  ) {
    super();
  }

  list(cwd: string, path: string, grantId?: string): void {
    this.selectRoot(cwd);
    void this.read(this.model.directories, workspaceResourceKey(path, grantId), 20, (signal) =>
      this.data.listWorkspaceDirectory(this.id, path, signal, grantId),
    );
  }

  preview(cwd: string, path: string, grantId?: string): void {
    this.selectRoot(cwd);
    void this.read(this.model.files, workspaceResourceKey(path, grantId), 4, (signal) =>
      this.data.readWorkspaceFile(this.id, path, signal, grantId),
    );
  }

  private selectRoot(cwd: string): void {
    if (this.cwd !== cwd) {
      this.cwd = cwd;
      this.reads.abort();
      this.reads = new AbortController();
      runInAction(() => {
        this.model.directories.clear();
        this.model.files.clear();
      });
    }
  }

  private async read<T>(
    cache: Map<string, WorkspaceResource<T>>,
    path: string,
    cacheLimit: number,
    load: (signal: AbortSignal) => Promise<T>,
  ): Promise<void> {
    if (cache.get(path)?.status === 'loading') {
      return;
    }
    const signal = this.reads.signal;
    const loading = { status: 'loading' } as const;
    runInAction(() => {
      cache.delete(path);
      cache.set(path, loading);
      if (cache.size > cacheLimit) {
        const oldest = cache.keys().next();
        if (!oldest.done) {
          cache.delete(oldest.value);
        }
      }
    });
    try {
      const value = await load(signal);
      if (!signal.aborted && cache.get(path) === loading) {
        runInAction(() => cache.set(path, { status: 'ready', value }));
      }
    } catch (error) {
      if (!signal.aborted && cache.get(path) === loading) {
        runInAction(() => cache.set(path, { status: 'error', error: describeError(error) }));
      }
    }
  }

  override dispose(): void {
    this.reads.abort();
    super.dispose();
  }
}
