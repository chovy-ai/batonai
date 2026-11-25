import { Disposable } from '@batonai/bedrock/dispose';
import {
  IAgentConversationDataService,
  type NativeImportCandidate,
  type NativeImportOutcome,
  type Provider,
} from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { conversationCoreMessages } from '../../common/i18n';
import type { ConversationError, IConversationImportModel } from '../agent-conversation.interface';

const selectionLimit = 100;

export class ConversationImportManager extends Disposable {
  static readonly deps = [IAgentConversationDataService] as const;
  private readonly state = observable.object(
    {
      provider: 'codex' as Provider,
      candidates: [] as readonly NativeImportCandidate[],
      nextCursor: undefined as string | undefined,
      selected: observable.set<string>(),
      outcomes: [] as readonly NativeImportOutcome[],
      loading: false,
      importing: false,
      cancelled: false,
      error: undefined as ConversationError | undefined,
    },
    {},
    { deep: false },
  );
  readonly model: IConversationImportModel = this.state;
  private historyRequest?: AbortController;
  private batch?: AbortController;

  constructor(private readonly data: IAgentConversationDataService) {
    super();
  }

  selectProvider(provider: Provider): void {
    if (provider === this.state.provider || this.state.importing) {
      return;
    }
    this.historyRequest?.abort();
    runInAction(() => {
      this.state.provider = provider;
      this.state.candidates = [];
      this.state.selected.clear();
      this.state.outcomes = [];
      this.state.cancelled = false;
      this.state.nextCursor = undefined;
    });
    void this.load(false);
  }

  select(id: string, checked: boolean): void {
    const { selected, candidates, importing } = this.state;
    if (importing) {
      return;
    }
    runInAction(() => {
      if (!checked) {
        selected.delete(id);
      } else if (
        selected.size < selectionLimit &&
        candidates.some((candidate) => candidate.sourceId === id && !candidate.importedId)
      ) {
        selected.add(id);
      }
    });
  }

  async load(older: boolean): Promise<void> {
    const { provider, nextCursor } = this.state;
    if (older && (!nextCursor || this.state.loading)) {
      return;
    }
    this.historyRequest?.abort();
    const request = new AbortController();
    this.historyRequest = request;
    runInAction(() => {
      this.state.loading = true;
      this.state.error = undefined;
    });
    try {
      const page = await this.data.listNativeHistory(
        provider,
        older ? nextCursor : undefined,
        request.signal,
      );
      if (!request.signal.aborted) {
        runInAction(() => {
          const entries = new Map(
            (older ? this.state.candidates : []).map((row) => [row.sourceId, row]),
          );
          for (const candidate of page.candidates) {
            entries.set(candidate.sourceId, candidate);
            if (candidate.importedId) {
              this.state.selected.delete(candidate.sourceId);
            }
          }
          this.state.candidates = [...entries.values()];
          this.state.nextCursor = page.nextCursor;
        });
      }
    } catch (error) {
      if (!request.signal.aborted) {
        runInAction(() => {
          this.state.error = describeError(error);
        });
      }
    } finally {
      if (this.historyRequest === request) {
        this.historyRequest = undefined;
        runInAction(() => {
          this.state.loading = false;
        });
      }
    }
  }

  async import(projectId: string): Promise<void> {
    const { selected, provider } = this.state;
    if (this.batch || !selected.size) {
      return;
    }
    const request = new AbortController();
    this.batch = request;
    runInAction(() => {
      this.state.importing = true;
      this.state.cancelled = false;
      this.state.error = undefined;
      this.state.outcomes = [];
    });
    try {
      const outcomes = await this.data.importNativeHistory(
        provider,
        [...selected],
        projectId,
        request.signal,
      );
      if (!request.signal.aborted) {
        this.applyOutcomes(outcomes);
      }
    } catch (error) {
      if (!request.signal.aborted) {
        runInAction(() => {
          this.state.error = describeError(error);
        });
      }
    } finally {
      if (this.batch === request) {
        this.batch = undefined;
        runInAction(() => {
          this.state.importing = false;
        });
      }
    }
  }

  private applyOutcomes(outcomes: readonly NativeImportOutcome[]): void {
    runInAction(() => {
      this.state.outcomes = outcomes.map((outcome) =>
        outcome.status === 'failed'
          ? { ...outcome, message: conversationCoreMessages.t('importConversationFailed') }
          : outcome,
      );
      const imported = new Map(
        outcomes.map(({ sourceId, conversationId }) => [sourceId, conversationId]),
      );
      this.state.candidates = this.state.candidates.map((candidate) => {
        const importedId = imported.get(candidate.sourceId);
        if (!importedId) {
          return candidate;
        }
        this.state.selected.delete(candidate.sourceId);
        return { ...candidate, importedId };
      });
    });
  }

  cancel(): void {
    if (this.batch) {
      this.batch.abort();
      runInAction(() => {
        this.state.cancelled = true;
      });
      void this.load(false);
    }
  }

  override dispose(): void {
    this.historyRequest?.abort();
    this.batch?.abort();
    super.dispose();
  }
}
