import { Disposable } from '@batonai/bedrock/dispose';
import { IAgentConversationDataService, type Provider, type Settings } from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { defaultSettings } from '../../common/settings';
import { IComposerService } from '../../composer/composer.interface';
import { NewConversationModel } from './new-conversation-model';
import type { RetentionManager } from './retention-manager';

export class NewConversationManager extends Disposable {
  static readonly deps = [
    IComposerService,
    IAgentConversationDataService,
    IHostFileService,
  ] as const;
  private readonly drafts = new Map<string, NewConversationModel>();
  private lastUsed?: { provider: Provider; settings: Settings };

  constructor(
    private readonly retention: RetentionManager,
    private readonly onCreated: (key: string, id: string) => void,
    private readonly composer: IComposerService,
    private readonly data: IAgentConversationDataService,
    private readonly host: IHostFileService,
  ) {
    super();
  }

  create(provider: Provider): string {
    const key = `new:${crypto.randomUUID()}`;
    this.drafts.set(key, new NewConversationModel(key, this.lastUsed?.provider ?? provider));
    this.composer.init(key, this.lastUsed?.settings ?? defaultSettings);
    return key;
  }

  get(key: string): NewConversationModel | undefined {
    return this.drafts.get(key);
  }

  discard(key: string): void {
    if (!this.drafts.get(key)?.creating && this.drafts.delete(key)) {
      this.composer.release(key);
    }
  }

  remember(provider: Provider, settings: Settings): void {
    this.lastUsed = { provider, settings };
  }

  async chooseDirectory(key: string): Promise<void> {
    const draft = this.drafts.get(key);
    if (!draft || draft.creating) {
      return;
    }
    try {
      const cwd = await this.host.chooseDirectory();
      if (cwd !== undefined && this.drafts.get(key) === draft && !draft.creating) {
        runInAction(() => {
          draft.cwd = cwd;
        });
      }
    } catch (error) {
      runInAction(() => {
        draft.error = describeError(error);
      });
    }
  }

  async send(key: string): Promise<void> {
    const draft = this.drafts.get(key);
    if (!draft || draft.creating || !this.composer.canSend(key)) {
      return;
    }
    const settings = this.composer.composer(key).settings;
    runInAction(() => {
      draft.creating = true;
      draft.error = undefined;
    });
    try {
      const { conversationId } = await this.data.createConversation({
        provider: draft.provider,
        cwd: draft.cwd,
        settings,
      });
      if (!this.drafts.has(key)) {
        return;
      }
      await this.submitNew(draft, conversationId);
    } catch (error) {
      runInAction(() => {
        draft.error = describeError(error);
      });
    } finally {
      runInAction(() => {
        draft.creating = false;
      });
    }
  }

  private async submitNew(draft: NewConversationModel, conversationId: string): Promise<void> {
    const hold = this.retention.open(conversationId);
    try {
      const manager = this.retention.get(conversationId);
      if (!manager) {
        return;
      }
      await manager.ready();
      if (!this.drafts.has(draft.key) || this.retention.get(conversationId) !== manager) {
        return;
      }
      this.composer.move(draft.key, conversationId);
      this.drafts.delete(draft.key);
      this.remember(draft.provider, this.composer.composer(conversationId).settings);
      this.onCreated(draft.key, conversationId);
      if (this.composer.canSend(conversationId)) {
        const { content, sentSettings } = this.composer.take(conversationId);
        await manager.commands.send({ ...content, ...sentSettings }, true);
      }
    } finally {
      hold.dispose();
    }
  }

  override dispose(): void {
    for (const key of this.drafts.keys()) {
      this.composer.release(key);
    }
    this.drafts.clear();
    super.dispose();
  }
}
