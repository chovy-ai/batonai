import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { IFileDataService } from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { describeError } from '../../common/session-error';
import type { WorkspaceResource } from '../session-base.interface';

type Preview = WorkspaceResource<{ readonly url: string; readonly text?: string }>;
interface Hold {
  count: number;
  generation: number;
}

export class SessionAttachmentManager extends Disposable {
  static readonly deps = [IFileDataService] as const;
  private readonly files = observable.map<string, WorkspaceResource<Blob>>({}, { deep: false });
  private readonly pending = new Map<string, AbortController>();
  private readonly holds = new Map<string, Hold>();
  private readonly previews = observable.map<string, Preview>({}, { deep: false });

  constructor(private readonly data: IFileDataService) {
    super();
  }

  get(id: string) {
    return this.files.get(id);
  }

  preview(id: string) {
    return this.previews.get(id);
  }

  hold(id: string) {
    let hold = this.holds.get(id);
    if (!hold) {
      hold = { count: 0, generation: 0 };
      this.holds.set(id, hold);
      const cached = this.files.get(id);
      if (cached) {
        this.updatePreview(id, cached);
      }
      void this.load(id, false);
    }
    hold.count++;
    return makeSafeDisposable(() => {
      if (--hold.count === 0) {
        this.holds.delete(id);
        this.clearPreview(id);
      }
    });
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
    this.updatePreview(id, resource);
  }

  private clearPreview(id: string): void {
    const previous = this.previews.get(id);
    if (previous?.status === 'ready') {
      URL.revokeObjectURL(previous.value.url);
    }
    runInAction(() => this.previews.delete(id));
  }

  private updatePreview(id: string, resource: WorkspaceResource<Blob>): void {
    const hold = this.holds.get(id);
    if (!hold) {
      return;
    }
    const generation = ++hold.generation;
    this.clearPreview(id);
    if (resource.status !== 'ready') {
      runInAction(() => this.previews.set(id, resource));
      return;
    }
    runInAction(() => this.previews.set(id, { status: 'loading' }));
    void this.preparePreview(id, resource.value, hold, generation);
  }

  private async preparePreview(id: string, blob: Blob, hold: Hold, generation: number) {
    try {
      const text = isTextMediaType(blob.type) ? await blob.slice(0, 1024 * 1024).text() : undefined;
      if (this.holds.get(id) !== hold || hold.generation !== generation) {
        return;
      }
      const url = URL.createObjectURL(blob);
      runInAction(() => this.previews.set(id, { status: 'ready', value: { url, text } }));
    } catch (error) {
      if (this.holds.get(id) === hold && hold.generation === generation) {
        runInAction(() => this.previews.set(id, { status: 'error', error: describeError(error) }));
      }
    }
  }

  override dispose(): void {
    for (const controller of this.pending.values()) {
      controller.abort();
    }
    this.pending.clear();
    this.holds.clear();
    for (const id of this.previews.keys()) {
      this.clearPreview(id);
    }
    super.dispose();
  }
}

function isTextMediaType(type: string): boolean {
  const mimeType = type.split(';', 1)[0] ?? '';
  return (
    mimeType.startsWith('text/') ||
    /^application\/(?:[\w.+-]+\+)?(?:json|xml)$/.test(mimeType) ||
    mimeType === 'application/yaml' ||
    mimeType === 'application/x-yaml'
  );
}
