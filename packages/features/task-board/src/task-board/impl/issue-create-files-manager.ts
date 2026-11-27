import { Disposable } from '@batonai/bedrock/dispose';
import { IFileDataService } from '@batonai/data-service';
import { runInAction } from 'mobx';
import { describeTaskBoardError } from '../../common/task-board-error';
import { IssueCreateFilesModel } from './issue-create-files-model';

/** Retains uploaded creation context across modal closes. Clearing aborts pending
 * uploads; late responses cannot restore discarded attachments. Errors stay visible
 * on the model, and successful files survive a partial batch failure.
 */
export class IssueCreateFilesManager extends Disposable {
  static readonly deps = [IFileDataService] as const;
  readonly model = new IssueCreateFilesModel();
  private readonly pending = new Set<AbortController>();

  constructor(private readonly data: IFileDataService) {
    super();
  }

  add(files: readonly File[]): void {
    if (files.length === 0) {
      return;
    }
    runInAction(() => {
      this.model.error = undefined;
    });
    for (const file of files) {
      const controller = new AbortController();
      this.pending.add(controller);
      runInAction(() => {
        this.model.pendingCount += 1;
      });
      void this.upload(file, controller);
    }
  }

  remove(fileId: string): void {
    runInAction(() => {
      this.model.files = this.model.files.filter((file) => file.fileId !== fileId);
    });
  }

  clear(): void {
    for (const controller of this.pending) {
      controller.abort();
    }
    this.pending.clear();
    runInAction(() => {
      this.model.files = [];
      this.model.pendingCount = 0;
      this.model.error = undefined;
    });
  }

  override dispose(): void {
    this.clear();
    super.dispose();
  }

  private async upload(file: File, controller: AbortController): Promise<void> {
    try {
      const result = await this.data.upload(file, {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        runInAction(() => {
          if (!this.model.files.some((item) => item.fileId === result.fileId)) {
            this.model.files = [...this.model.files, result];
          }
        });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        runInAction(() => {
          this.model.error = describeTaskBoardError(error);
        });
      }
    } finally {
      if (this.pending.delete(controller)) {
        runInAction(() => {
          this.model.pendingCount -= 1;
        });
      }
    }
  }
}
