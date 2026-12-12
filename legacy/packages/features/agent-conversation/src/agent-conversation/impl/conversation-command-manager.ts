import { Disposable } from '@batonai/bedrock/dispose';
import { IAgentConversationDataService, type SubmitItem } from '@batonai/data-service';
import { ISessionBaseService } from '@batonai/session-base';
export class ConversationCommandManager extends Disposable {
  static readonly deps = [IAgentConversationDataService, ISessionBaseService] as const;
  private compacting = false;
  private compactRequest?: string;
  constructor(
    private readonly id: string,
    private readonly key: string,
    private readonly data: IAgentConversationDataService,
    private readonly sessions: ISessionBaseService,
  ) {
    super();
  }
  send(item: SubmitItem, submitOnly = false, requestId?: string): boolean {
    return this.sessions.send(this.key, item, submitOnly ? 'send' : 'steer', requestId);
  }
  async compact(): Promise<boolean> {
    if (this.compacting) {
      return false;
    }
    this.sessions.clearError(this.key);
    this.compacting = true;
    this.compactRequest ??= crypto.randomUUID();
    try {
      const turn = await this.data.compactConversation(this.id, this.compactRequest);
      this.compactRequest = undefined;
      this.sessions.submittedTurn(this.key, turn);
      return true;
    } catch (error) {
      this.sessions.reportError(this.key, error);
      return false;
    } finally {
      this.compacting = false;
    }
  }
  async run(command: () => Promise<void>): Promise<void> {
    this.sessions.clearError(this.key);
    try {
      await command();
    } catch (error) {
      this.sessions.reportError(this.key, error);
    }
  }
}
