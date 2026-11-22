import { Disposable } from '@batonai/bedrock/dispose';
import { IFileDataService } from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import type { WorkspaceResource } from '../agent-conversation.interface';

export class ConversationAttachmentManager extends Disposable {
  static readonly deps = [IFileDataService] as const;
  private readonly files = observable.map<string, WorkspaceResource<Blob>>({}, { deep: false });
  private readonly pending = new Map<string, AbortController>();

  constructor(private readonly data: IFileDataService) {
    super();
  }

  get(id: string) {
    return this.files.get(id);
  }

  async load(id: string, reload: boolean): Promise<void> {
    if (this.pending.has(id) || (!reload && this.files.get(id)?.status === 'ready')) {
      return;
    }
    const controller = new AbortController();
    this.pending.set(id, controller);
    this.store(id, { status: 'loading' });
    try {
      const value = await this.data.readFile(id, controller.signal);
      if (!controller.signal.aborted) {
        this.store(id, { status: 'ready', value });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.store(id, { status: 'error', error: describeError(error) });
      }
    } finally {
      this.pending.delete(id);
    }
  }

  private store(id: string, resource: WorkspaceResource<Blob>): void {
    runInAction(() => {
      this.files.delete(id);
      this.files.set(id, resource);
      const size = this.files.size;
      if (size > 5) {
        for (const key of this.files.keys()) {
          if (!this.pending.has(key)) {
            this.files.delete(key);
            break;
          }
        }
      }
    });
  }

  override dispose(): void {
    for (const controller of this.pending.values()) {
      controller.abort();
    }
    this.pending.clear();
    super.dispose();
  }
}
