import { Disposable } from '@batonai/bedrock/dispose';
import {
  type ConversationResource,
  type FileEdit,
  IAgentConversationDataService,
} from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import type {
  ConversationError,
  IConversationResourcesModel,
  WorkspaceResource,
} from '../agent-conversation.interface';

export class ConversationResourcesManager extends Disposable {
  static readonly deps = [IAgentConversationDataService] as const;
  private readonly lifetime = new AbortController();
  private readonly state = observable.object(
    {
      entries: [] as readonly ConversationResource[],
      changes: observable.map<string, WorkspaceResource<FileEdit>>([], { deep: false }),
      loading: false,
      incomplete: false,
      nextBefore: undefined as number | undefined,
      error: undefined as ConversationError | undefined,
    },
    {},
    { deep: false },
  );
  readonly model: IConversationResourcesModel = this.state;
  private opened = false;
  private refreshPending = false;

  constructor(
    private readonly id: string,
    private readonly data: IAgentConversationDataService,
  ) {
    super();
  }

  refreshIfOpened(): void {
    if (this.opened) {
      void this.load(false);
    }
  }

  async load(older: boolean): Promise<void> {
    if (this.state.loading) {
      this.refreshPending ||= !older;
      return;
    }
    const before = older ? this.state.nextBefore : undefined;
    if (older && !before) {
      return;
    }
    const signal = this.lifetime.signal;
    this.opened = true;
    runInAction(() => {
      this.state.loading = true;
      this.state.error = undefined;
    });
    try {
      const page = await this.data.listResources(this.id, before, signal);
      if (!signal.aborted) {
        this.applyPage(page.entries, page.nextBefore, older, page.incomplete === true);
      }
    } catch (error) {
      if (!signal.aborted) {
        runInAction(() => {
          this.state.error = describeError(error);
        });
      }
    } finally {
      runInAction(() => {
        this.state.loading = false;
      });
      if (!signal.aborted && this.refreshPending) {
        this.refreshPending = false;
        void this.load(false);
      }
    }
  }

  private applyPage(
    entries: readonly ConversationResource[],
    nextBefore: number | undefined,
    older: boolean,
    incomplete: boolean,
  ): void {
    runInAction(() => {
      this.state.incomplete = incomplete;
      if (older) {
        this.state.entries = [...this.state.entries, ...entries];
      } else {
        const tail = entries.at(-1)?.seq ?? 0;
        const overlaps = this.state.entries.some(({ seq }) => seq === tail);
        this.state.entries = overlaps
          ? [...entries, ...this.state.entries.filter(({ seq }) => seq < tail)]
          : entries;
        if (overlaps && nextBefore) {
          return;
        }
      }
      this.state.nextBefore = nextBefore;
    });
  }

  async preview(seq: number, index: number): Promise<void> {
    const key = `${seq}:${index}`;
    const { changes } = this.state;
    if (changes.get(key)?.status === 'loading') {
      return;
    }
    const signal = this.lifetime.signal;
    runInAction(() => {
      changes.set(key, { status: 'loading' });
    });
    try {
      const value = await this.data.readChange(this.id, seq, index, signal);
      if (!signal.aborted) {
        runInAction(() => changes.set(key, { status: 'ready', value }));
      }
    } catch (error) {
      if (!signal.aborted) {
        runInAction(() => changes.set(key, { status: 'error', error: describeError(error) }));
      }
    }
  }

  override dispose(): void {
    this.lifetime.abort();
    super.dispose();
  }
}
