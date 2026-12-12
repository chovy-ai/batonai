import type { FileRef } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IIssueCreateFilesModel, TaskBoardError } from '../task-board.interface';

export class IssueCreateFilesModel implements IIssueCreateFilesModel {
  files: FileRef[] = [];
  pendingCount = 0;
  error: TaskBoardError | undefined = undefined;

  constructor() {
    makeAutoObservable(this, { files: observable.shallow, error: observable.ref });
  }
}
