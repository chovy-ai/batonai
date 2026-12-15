import { Disposable } from '@batonai/bedrock/dispose';
import {
  type FileEdit,
  IAgentConversationDataService,
  type WorkspaceDirectory,
  type WorkspacePreview,
} from '@batonai/data-service';
import type { IDaemonSubscription } from '@batonai/infra';
import { runInAction } from 'mobx';
import { ISessionService } from '../../session';
import type { ConversationModel } from './conversation-model';

export class ArtifactsManager extends Disposable {
  static readonly deps = [IAgentConversationDataService, ISessionService] as const;
  private resourceSubscription?: IDaemonSubscription;

  constructor(
    private readonly state: ConversationModel,
    private readonly conversationData: IAgentConversationDataService,
    private readonly sessionBase: ISessionService,
  ) {
    super();
  }

  clearSubscription(): void {
    this.resourceSubscription?.dispose();
    this.resourceSubscription = undefined;
  }

  subscribeResources(conversationId: string): void {
    this.clearSubscription();
    this.resourceSubscription = this.conversationData.subscribeConversation(
      conversationId,
      (push) => {
        if (
          push.type === 'conversation.events' &&
          push.events?.some((event) => event.type === 'conversation.resources_changed')
        ) {
          void this.refreshResources();
        }
      },
    );
  }

  async refreshResources(): Promise<void> {
    if (!this.state.conversationId) {
      return;
    }
    try {
      const page = await this.conversationData.listResources(this.state.conversationId);
      runInAction(() => {
        this.state.resources = [...page.entries];
        this.state.resourcesNextBefore = page.nextBefore;
      });
    } catch {
      // Ignore transient resource load errors.
    }
  }

  async loadMoreResources(): Promise<void> {
    const id = this.state.conversationId;
    const before = this.state.resourcesNextBefore;
    if (!id || before === undefined) {
      return;
    }
    try {
      const page = await this.conversationData.listResources(id, before);
      runInAction(() => {
        this.state.resources = [...this.state.resources, ...page.entries];
        this.state.resourcesNextBefore = page.nextBefore;
      });
    } catch {
      // Ignore transient resource load errors.
    }
  }

  async listWorkspaceDirectory(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspaceDirectory> {
    if (!this.state.conversationId) {
      return { path, entries: [], truncated: false };
    }
    return this.conversationData.listWorkspaceDirectory(
      this.state.conversationId,
      path,
      signal,
      grantId,
    );
  }

  async readWorkspaceFile(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspacePreview> {
    if (!this.state.conversationId) {
      throw new Error('No active conversation.');
    }
    return this.conversationData.readWorkspaceFile(
      this.state.conversationId,
      path,
      signal,
      grantId,
    );
  }

  async readChange(seq: number, index: number, signal?: AbortSignal): Promise<FileEdit> {
    if (!this.state.conversationId) {
      throw new Error('No active conversation.');
    }
    return this.conversationData.readChange(this.state.conversationId, seq, index, signal);
  }

  async loadChangeDiff(itemId: string, changeIndex: number): Promise<void> {
    const key = this.state.sessionKey;
    if (!key || !this.state.conversationId) {
      return;
    }
    const seq = this.sessionBase.findItemEventSeq(key, itemId);
    if (seq === undefined) {
      return;
    }
    try {
      const edit = await this.readChange(seq, changeIndex);
      if (edit.diff !== undefined) {
        this.sessionBase.cacheChangeDiff(key, itemId, changeIndex, edit.diff);
      }
    } catch {
      // Ignore transient diff load errors.
    }
  }

  override dispose(): void {
    this.clearSubscription();
    super.dispose();
  }
}
