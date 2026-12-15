import { Disposable } from '@batonai/bedrock/dispose';
import {
  type Answer,
  IFileDataService,
  IResourceDataService,
  type QueueAction,
  type SubmitInput,
  type TurnNavigationEntry,
  type TurnNavigationQuery,
} from '@batonai/data-service';
import type { IDaemonSubscription } from '@batonai/infra';
import { observable, runInAction } from 'mobx';
import { type ComposerSubmission, type ComposerTarget, IComposerService } from '../../composer';
import type { ISessionModel, ISessionService, SessionSource } from '../contract/session.interface';
import {
  applySessionEvent,
  applySnapshotToModel,
  prependTurnsToModel,
  setModelQueueState,
} from './session-event-reducer';
import { SessionModel } from './session-model';

interface SessionRecord {
  readonly model: SessionModel;
  readonly source: SessionSource;
  subscription?: IDaemonSubscription;
  lastSeq: number;
}

const OLDER_TURN_PAGE_SIZE = 20;

export class SessionService extends Disposable implements ISessionService {
  static readonly deps = [IFileDataService, IResourceDataService, IComposerService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly sessions = observable.map<string, SessionRecord>({}, { deep: false });
  /** Signed attachment URLs; written only after a signing request returns. */
  private readonly attachmentUrls = observable.map<string, string>();
  /** Attachments asked for once; a failed signing is not retried until the app restarts. */
  private readonly requested = new Set<string>();
  private readonly unsigned = new Set<string>();
  private signing = false;

  constructor(
    private readonly fileData: IFileDataService,
    private readonly resourceData: IResourceDataService,
    private readonly composers: IComposerService,
  ) {
    super();
  }

  override dispose(): void {
    for (const key of [...this.sessions.keys()]) {
      this.destroy(key);
    }
    super.dispose();
  }

  async open(key: string, source: SessionSource): Promise<void> {
    this.destroy(key);
    const model = new SessionModel(key);
    const record: SessionRecord = { model, source, lastSeq: 0 };
    runInAction(() => {
      this.sessions.set(key, record);
    });
    this.composers.open(key, this.composerTarget(record));

    record.subscription = source.subscribe((events, toSeq) => {
      runInAction(() => {
        for (const event of events) {
          if (event.seq > 0) {
            if (event.seq <= record.lastSeq) {
              continue;
            }
            record.lastSeq = event.seq;
          }
          applySessionEvent(model, event);
        }
        if (toSeq > record.lastSeq) {
          record.lastSeq = toSeq;
        }
      });
    });

    await this.loadSnapshot(record);
  }

  destroy(key: string): void {
    const existing = this.sessions.get(key);
    if (!existing) {
      return;
    }
    existing.subscription?.dispose();
    runInAction(() => {
      this.sessions.delete(key);
    });
    this.composers.destroy(key);
  }

  session(key: string): ISessionModel | undefined {
    return this.sessions.get(key)?.model;
  }

  async loadOlder(key: string): Promise<void> {
    const record = this.sessions.get(key);
    if (!record || record.model.loadingOlder || !record.model.hasOlderTurns) {
      return;
    }
    const oldestIndex = record.model.turns[0]?.turn.index;
    if (oldestIndex === undefined) {
      return;
    }
    runInAction(() => {
      record.model.loadingOlder = true;
    });
    try {
      const page = await record.source.loadOlderTurns(oldestIndex, OLDER_TURN_PAGE_SIZE);
      runInAction(() => {
        prependTurnsToModel(record.model, page.turns, page.hasOlderTurns);
      });
    } finally {
      runInAction(() => {
        record.model.loadingOlder = false;
      });
    }
  }

  async readTurnNavigation(
    key: string,
    query: TurnNavigationQuery = {},
  ): Promise<readonly TurnNavigationEntry[]> {
    const record = this.sessions.get(key);
    if (!record) {
      return [];
    }
    if (!record.source.readTurnNavigation) {
      return record.model.turnNavigation;
    }
    const page = await record.source.readTurnNavigation(query);
    runInAction(() => {
      record.model.remoteTurnNavigation = [...page.entries];
    });
    return page.entries;
  }

  findItemEventSeq(key: string, itemId: string): number | undefined {
    const record = this.sessions.get(key);
    if (!record) {
      return undefined;
    }
    let seq: number | undefined;
    for (const turn of record.model.turns) {
      for (const event of turn.events) {
        const id =
          event.itemId ||
          (event.type === 'item.started' || event.type === 'item.completed'
            ? event.payload.itemId
            : '');
        if (id === itemId) {
          seq = event.seq;
        }
      }
    }
    return seq;
  }

  cacheChangeDiff(key: string, itemId: string, changeIndex: number, diff: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.loadedChangeDiffs = {
        ...record.model.loadedChangeDiffs,
        [`${itemId}:${changeIndex}`]: diff,
      };
    });
  }

  fileUrl(fileId: string): string {
    return this.fileData.fileUrl(fileId);
  }

  attachmentUrl(resourceId: string): string | undefined {
    const url = this.attachmentUrls.get(resourceId);
    if (url === undefined && !this.requested.has(resourceId)) {
      this.requested.add(resourceId);
      this.unsigned.add(resourceId);
      queueMicrotask(() => {
        void this.signAttachments();
      });
    }
    return url;
  }

  async interrupt(key: string): Promise<void> {
    const record = this.sessions.get(key);
    const activeTurnId = record?.model.activeTurnId;
    if (!record || !activeTurnId) {
      return;
    }
    await record.source.interruptTurn(activeTurnId);
  }

  async answer(key: string, interactionId: string, answer: Answer): Promise<void> {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    await record.source.answerInteraction(interactionId, answer);
  }

  async updateQueue(key: string, action: QueueAction): Promise<void> {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    const nextQueue = await record.source.updateQueue(action, record.model.queue.revision);
    runInAction(() => {
      setModelQueueState(record.model, nextQueue);
    });
  }

  setFindOpen(key: string, open: boolean): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.findOpen = open;
      if (open) {
        record.model.findFocusRequestId += 1;
      } else {
        record.model.findQuery = '';
        record.model.activeFindIndex = 0;
      }
    });
  }

  setFindQuery(key: string, query: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.findQuery = query;
      record.model.activeFindIndex = 0;
    });
  }

  stepFind(key: string, delta: 1 | -1): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      const count = record.model.findMatches.length;
      record.model.activeFindIndex =
        count === 0 ? 0 : (record.model.activeFindIndex + delta + count) % count;
    });
  }

  /** The session's composer sends through the source and records what it sent on the model. */
  private composerTarget(record: SessionRecord): ComposerTarget {
    const { model, source } = record;
    return {
      send: async (submission) => {
        const result = await source.submit(submission.input, crypto.randomUUID());
        runInAction(() => {
          recordCitations(model, result.submission.submissionId, submission);
          setModelQueueState(model, result.queue, result.submission);
        });
      },
      steer: async (submission) => {
        const result = await source.steer({
          text: submission.input.text,
          attachments: [...submission.input.attachments],
        });
        runInAction(() => {
          recordCitations(
            model,
            result.message.submissionId || result.message.messageId,
            submission,
          );
        });
      },
      replaceQueued: async (submissionId: string, input: SubmitInput) => {
        const queue = await source.updateQueue(
          { type: 'replace', submissionId, input },
          model.queue.revision,
        );
        runInAction(() => {
          setModelQueueState(model, queue);
        });
      },
      readDraft: source.readDraft?.bind(source),
      saveDraft: source.saveDraft?.bind(source),
      clearDraft: source.clearDraft?.bind(source),
      listWorkspaceDirectory: source.listWorkspaceDirectory?.bind(source),
      listSkills: source.listSkills?.bind(source),
      runSlashCommand: source.runSlashCommand?.bind(source),
    };
  }

  private async loadSnapshot(record: SessionRecord): Promise<void> {
    runInAction(() => {
      record.model.loading = true;
      record.model.error = undefined;
    });
    try {
      const snapshot = await record.source.loadSnapshot();
      record.lastSeq = Math.max(record.lastSeq, snapshot.lastSeq);
      runInAction(() => {
        applySnapshotToModel(record.model, snapshot);
      });
    } catch (error) {
      runInAction(() => {
        record.model.error = error instanceof Error ? error.message : String(error);
      });
    } finally {
      runInAction(() => {
        record.model.loading = false;
      });
    }
  }

  /** Signs every attachment read since the last batch; a failure leaves them unsigned. */
  private async signAttachments(): Promise<void> {
    if (this.signing || this.unsigned.size === 0 || !this.resourceData.available) {
      return;
    }
    this.signing = true;
    const ids = [...this.unsigned];
    this.unsigned.clear();
    try {
      const urls = await this.resourceData.accessUrls(ids);
      runInAction(() => {
        for (const [id, url] of urls) {
          this.attachmentUrls.set(id, url);
        }
      });
    } catch {
      // The attachments show without previews; signing again would repeat the same failure.
    } finally {
      this.signing = false;
      if (this.unsigned.size > 0) {
        void this.signAttachments();
      }
    }
  }
}

/** Keeps a message's citations and typed text so the timeline shows them instead of the prompt. */
function recordCitations(
  model: SessionModel,
  messageKey: string | undefined,
  submission: ComposerSubmission,
): void {
  if (!messageKey || submission.citations.length === 0) {
    return;
  }
  model.messageCitations = {
    ...model.messageCitations,
    [messageKey]: submission.citations,
  };
  model.messageDisplayText = { ...model.messageDisplayText, [messageKey]: submission.displayText };
}
