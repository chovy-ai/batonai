import type { WorkspaceDirectory, WorkspacePreview } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  IConversationWorkspaceModel,
  WorkspaceResource,
} from '../agent-conversation.interface';

export class ConversationWorkspaceModel implements IConversationWorkspaceModel {
  directories = new Map<string, WorkspaceResource<WorkspaceDirectory>>();
  files = new Map<string, WorkspaceResource<WorkspacePreview>>();

  constructor() {
    makeAutoObservable(this, { directories: observable.shallow, files: observable.shallow });
  }
}
