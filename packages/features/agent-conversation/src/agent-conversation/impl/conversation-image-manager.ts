import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { IFileDataService } from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import type { ConversationImageState } from '../agent-conversation.interface';

interface Read {
  references: number;
  controller: AbortController;
}

export class ConversationImageManager extends Disposable {
  static readonly deps = [IFileDataService] as const;
  private readonly reads = new Map<string, Read>();
  readonly images = observable.map<string, ConversationImageState>(undefined, { deep: false });

  constructor(private readonly files: IFileDataService) {
    super();
  }

  hold(id: string) {
    let read = this.reads.get(id);
    if (!read) {
      read = { references: 0, controller: new AbortController() };
      this.reads.set(id, read);
      this.read(id, read.controller.signal);
    }
    read.references++;
    return makeSafeDisposable(() => {
      if (read && --read.references === 0) {
        this.release(id);
      }
    });
  }

  retry(id: string): void {
    const read = this.reads.get(id);
    if (read && this.images.get(id)?.status === 'error') {
      read.controller = new AbortController();
      this.read(id, read.controller.signal);
    }
  }

  private read(id: string, signal: AbortSignal): void {
    runInAction(() => this.images.set(id, { status: 'loading' }));
    void this.load(id, signal);
  }

  private async load(id: string, signal: AbortSignal): Promise<void> {
    try {
      const blob = await this.files.readImage(id, signal);
      if (!signal.aborted) {
        const url = URL.createObjectURL(blob);
        runInAction(() => this.images.set(id, { status: 'ready', url, mimeType: blob.type }));
      }
    } catch (error) {
      if (!signal.aborted) {
        runInAction(() => this.images.set(id, { status: 'error', error: describeError(error) }));
      }
    }
  }

  private release(id: string): void {
    this.reads.get(id)?.controller.abort();
    this.reads.delete(id);
    const image = this.images.get(id);
    if (image?.status === 'ready') {
      URL.revokeObjectURL(image.url);
    }
    runInAction(() => this.images.delete(id));
  }

  override dispose(): void {
    for (const id of this.reads.keys()) {
      this.release(id);
    }
    super.dispose();
  }
}
