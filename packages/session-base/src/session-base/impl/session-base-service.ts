import { Disposable } from '@batonai/bedrock/dispose';
import {
  type Answer,
  type ConversationReference,
  type FileRef,
  IFileDataService,
  type PathRef,
  type QueueAction,
  type SubmitItem,
  type TurnNavigationEntry,
  type TurnNavigationQuery,
  type WorkspaceEntry,
} from '@batonai/data-service';
import type { IDaemonSubscription } from '@batonai/infra';
import { type AssistantCitation, formatCitationsForPrompt } from '@batonai/ui/components';
import { runInAction } from 'mobx';
import type {
  ISessionBaseService,
  ISessionModel,
  SessionSkillSuggestion,
  SessionSource,
} from '../session-base.interface';
import {
  applySessionEvent,
  applySnapshotToModel,
  clearModelDraft,
  prependTurnsToModel,
  restoreModelDraft,
  setModelQueueState,
  snapshotModelDraft,
} from './session-event-reducer';
import { SessionModel } from './session-model';

interface SessionRecord {
  readonly model: SessionModel;
  readonly source: SessionSource;
  readonly pendingFiles: Map<string, File>;
  subscription?: IDaemonSubscription;
  lastSeq: number;
}

const OLDER_TURN_PAGE_SIZE = 20;

export class SessionBaseService extends Disposable implements ISessionBaseService {
  static readonly deps = [IFileDataService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly sessions = new Map<string, SessionRecord>();

  constructor(private readonly fileData: IFileDataService) {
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
    const savedDraft = source.readDraft?.();
    if (savedDraft) {
      runInAction(() => {
        restoreModelDraft(model, savedDraft);
      });
    }

    const record: SessionRecord = { model, source, pendingFiles: new Map(), lastSeq: 0 };
    this.sessions.set(key, record);

    record.subscription = source.subscribe((events, toSeq) => {
      runInAction(() => {
        for (const event of events) {
          if (event.seq <= record.lastSeq) {
            continue;
          }
          record.lastSeq = event.seq;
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
    this.sessions.delete(key);
  }

  session(key: string): ISessionModel | undefined {
    return this.sessions.get(key)?.model;
  }

  async retry(key: string): Promise<void> {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    await this.loadSnapshot(record);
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

  setDraftText(key: string, text: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.draftText = text;
    });
    this.persistDraft(record);
  }

  setQuote(key: string, quote?: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.quote = quote;
    });
    this.persistDraft(record);
  }

  addCitation(key: string, citation: AssistantCitation, openEditor = false): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      const existingIdx = record.model.citations.findIndex((item) => item.id === citation.id);
      if (existingIdx >= 0) {
        record.model.citations[existingIdx] = citation;
      } else {
        record.model.citations.push(citation);
      }
      if (openEditor) {
        record.model.editingCitationId = citation.id;
      }
    });
    this.persistDraft(record);
  }

  updateCitationComment(key: string, citationId: string, comment: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      const idx = record.model.citations.findIndex((item) => item.id === citationId);
      const current = idx >= 0 ? record.model.citations[idx] : undefined;
      if (current) {
        const trimmed = comment.trim();
        record.model.citations[idx] = {
          ...current,
          comment: trimmed ? comment : undefined,
        };
      }
    });
    this.persistDraft(record);
  }

  removeCitation(key: string, citationId: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.citations = record.model.citations.filter((item) => item.id !== citationId);
      if (record.model.editingCitationId === citationId) {
        record.model.editingCitationId = undefined;
      }
    });
    this.persistDraft(record);
  }

  setEditingCitationId(key: string, citationId?: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.editingCitationId = citationId;
    });
  }

  clearCitations(key: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.citations = [];
      record.model.editingCitationId = undefined;
    });
    this.persistDraft(record);
  }

  async addFile(key: string, file: File): Promise<FileRef | undefined> {
    const record = this.sessions.get(key);
    if (!record) {
      return undefined;
    }
    const pendingId = `upload:${crypto.randomUUID()}`;
    const isImage = file.type.startsWith('image/');
    const previewUrl =
      isImage && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : undefined;
    record.pendingFiles.set(pendingId, file);
    runInAction(() => {
      record.model.pendingUploads.push({
        id: pendingId,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        previewUrl,
        progress: 0,
      });
    });
    return this.executePendingUpload(record, pendingId, file);
  }

  async retryUpload(key: string, pendingId: string): Promise<FileRef | undefined> {
    const record = this.sessions.get(key);
    const file = record?.pendingFiles.get(pendingId);
    if (!record || !file) {
      return undefined;
    }
    runInAction(() => {
      const idx = record.model.pendingUploads.findIndex((item) => item.id === pendingId);
      const current = idx >= 0 ? record.model.pendingUploads[idx] : undefined;
      if (current) {
        record.model.pendingUploads[idx] = { ...current, progress: 0, error: undefined };
      }
    });
    return this.executePendingUpload(record, pendingId, file);
  }

  dismissUpload(key: string, pendingId: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    const target = record.model.pendingUploads.find((item) => item.id === pendingId);
    if (
      target?.previewUrl &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      URL.revokeObjectURL(target.previewUrl);
    }
    record.pendingFiles.delete(pendingId);
    runInAction(() => {
      record.model.pendingUploads = record.model.pendingUploads.filter(
        (item) => item.id !== pendingId,
      );
    });
  }

  async addPastedText(key: string, text: string): Promise<FileRef | undefined> {
    const record = this.sessions.get(key);
    if (!record) {
      return undefined;
    }
    const blob = new Blob([text], { type: 'text/plain' });
    const uploaded = await this.fileData.upload(blob, {
      name: `pasted-${Date.now()}.txt`,
      mimeType: 'text/plain',
    });
    runInAction(() => {
      if (!record.model.attachments.some((item) => item.fileId === uploaded.fileId)) {
        record.model.attachments.push(uploaded);
      }
      if (!record.model.pastedFileIds.includes(uploaded.fileId)) {
        record.model.pastedFileIds.push(uploaded.fileId);
      }
      record.model.pastedTextByFileId = {
        ...record.model.pastedTextByFileId,
        [uploaded.fileId]: text,
      };
    });
    this.persistDraft(record);
    return uploaded;
  }

  removeAttachment(key: string, fileId: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    if (
      record.pendingFiles.has(fileId) ||
      record.model.pendingUploads.some((u) => u.id === fileId)
    ) {
      this.dismissUpload(key, fileId);
      return;
    }
    runInAction(() => {
      record.model.attachments = record.model.attachments.filter((item) => item.fileId !== fileId);
      record.model.references = record.model.references.filter((item) => item.id !== fileId);
      record.model.pastedFileIds = record.model.pastedFileIds.filter((id) => id !== fileId);
      if (fileId in record.model.pastedTextByFileId) {
        const next = { ...record.model.pastedTextByFileId };
        delete next[fileId];
        record.model.pastedTextByFileId = next;
      }
    });
    this.persistDraft(record);
  }

  addPath(key: string, pathRef: PathRef): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      if (!record.model.paths.some((item) => item.path === pathRef.path)) {
        record.model.paths.push(pathRef);
      }
    });
    this.persistDraft(record);
  }

  removePath(key: string, path: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.paths = record.model.paths.filter((item) => item.path !== path);
    });
    this.persistDraft(record);
  }

  addReference(
    key: string,
    reference: Omit<ConversationReference, 'offset'> & { readonly offset?: number },
  ): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    const nextRef: ConversationReference = {
      kind: reference.kind,
      id: reference.id,
      label: reference.label,
      offset: reference.offset ?? record.model.draftText.length,
    };
    runInAction(() => {
      const idx = record.model.references.findIndex((item) => item.id === nextRef.id);
      if (idx >= 0) {
        record.model.references[idx] = nextRef;
      } else {
        record.model.references.push(nextRef);
      }
    });
    this.persistDraft(record);
  }

  removeReference(key: string, id: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.references = record.model.references.filter((item) => item.id !== id);
    });
    this.persistDraft(record);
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

  syncMentionPaths(key: string, activePaths: readonly string[]): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    const activeSet = new Set(activePaths);
    const nextPaths = record.model.paths.filter(
      (item) => activeSet.has(item.path) || !record.model.draftText.includes(`@${item.path}`),
    );
    if (nextPaths.length === record.model.paths.length) {
      return;
    }
    runInAction(() => {
      record.model.paths = nextPaths;
    });
    this.persistDraft(record);
  }

  fileUrl(fileId: string): string {
    return this.fileData.fileUrl(fileId);
  }

  async send(key: string, overrides?: Partial<SubmitItem>): Promise<void> {
    const record = this.sessions.get(key);
    if (!record?.model.canSend || record.model.isSending) {
      return;
    }
    runInAction(() => {
      record.model.isSending = true;
    });
    try {
      const citationsSnapshot = [...record.model.citations];
      const rawDraftText = record.model.draftText;
      const formattedText =
        citationsSnapshot.length > 0
          ? formatCitationsForPrompt(citationsSnapshot, rawDraftText)
          : record.model.quote
            ? `> ${record.model.quote}\n\n${rawDraftText}`
            : rawDraftText;
      const item: SubmitItem = {
        text: formattedText,
        files: [...record.model.attachments],
        paths: [...record.model.paths],
        ...(record.model.references.length > 0 ? { references: [...record.model.references] } : {}),
        ...overrides,
      };

      if (record.model.editingSubmissionId) {
        const submissionId = record.model.editingSubmissionId;
        const nextQueue = await record.source.updateQueue(
          { type: 'replace', submissionId, item },
          record.model.queue.revision,
        );
        runInAction(() => {
          setModelQueueState(record.model, nextQueue);
          record.model.editingSubmissionId = undefined;
          if (record.model.savedBeforeEdit) {
            restoreModelDraft(record.model, record.model.savedBeforeEdit);
            record.model.savedBeforeEdit = undefined;
          } else {
            clearModelDraft(record.model);
            record.model.citations = [];
            record.model.editingCitationId = undefined;
          }
        });
        this.persistDraft(record);
        return;
      }

      const result = await record.source.submit(item, crypto.randomUUID());
      runInAction(() => {
        if (citationsSnapshot.length > 0) {
          record.model.messageCitations = {
            ...record.model.messageCitations,
            [result.submission.submissionId]: citationsSnapshot,
          };
          record.model.messageDisplayText = {
            ...record.model.messageDisplayText,
            [result.submission.submissionId]: rawDraftText,
          };
        }
        setModelQueueState(record.model, result.queue, result.submission);
        clearModelDraft(record.model);
        record.model.citations = [];
        record.model.editingCitationId = undefined;
      });
      record.source.clearDraft?.();
    } finally {
      runInAction(() => {
        record.model.isSending = false;
      });
    }
  }

  async steer(key: string): Promise<void> {
    const record = this.sessions.get(key);
    if (!record?.model.canSend || record.model.isSending) {
      return;
    }
    runInAction(() => {
      record.model.isSending = true;
    });
    try {
      const citationsSnapshot = [...record.model.citations];
      const rawDraftText = record.model.draftText;
      const text =
        citationsSnapshot.length > 0
          ? formatCitationsForPrompt(citationsSnapshot, rawDraftText)
          : record.model.quote
            ? `> ${record.model.quote}\n\n${rawDraftText}`
            : rawDraftText;
      const result = await record.source.steer({
        text,
        files: [...record.model.attachments],
        paths: [...record.model.paths],
      });
      runInAction(() => {
        if (citationsSnapshot.length > 0) {
          const messageKey = result.message.submissionId || result.message.messageId;
          if (messageKey) {
            record.model.messageCitations = {
              ...record.model.messageCitations,
              [messageKey]: citationsSnapshot,
            };
            record.model.messageDisplayText = {
              ...record.model.messageDisplayText,
              [messageKey]: rawDraftText,
            };
          }
        }
        clearModelDraft(record.model);
        record.model.citations = [];
        record.model.editingCitationId = undefined;
      });
      record.source.clearDraft?.();
    } finally {
      runInAction(() => {
        record.model.isSending = false;
      });
    }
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

  startEditSubmission(key: string, submissionId: string): void {
    const record = this.sessions.get(key);
    if (!record) {
      return;
    }
    const target = record.model.submissions.find((item) => item.submissionId === submissionId);
    if (!target) {
      return;
    }
    runInAction(() => {
      if (!record.model.editingSubmissionId) {
        record.model.savedBeforeEdit = snapshotModelDraft(record.model);
      }
      record.model.editingSubmissionId = submissionId;
      restoreModelDraft(record.model, {
        text: target.item.text,
        files: target.item.files,
        paths: target.item.paths,
        pastedFileIds: [],
      });
    });
  }

  cancelEditSubmission(key: string): void {
    const record = this.sessions.get(key);
    if (!record?.model.editingSubmissionId) {
      return;
    }
    runInAction(() => {
      record.model.editingSubmissionId = undefined;
      if (record.model.savedBeforeEdit) {
        restoreModelDraft(record.model, record.model.savedBeforeEdit);
        record.model.savedBeforeEdit = undefined;
      } else {
        clearModelDraft(record.model);
      }
    });
    this.persistDraft(record);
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

  async listWorkspaceDirectory(key: string, path: string): Promise<readonly WorkspaceEntry[]> {
    const record = this.sessions.get(key);
    if (!record?.source.listWorkspaceDirectory) {
      return [];
    }
    return record.source.listWorkspaceDirectory(path);
  }

  async listSkills(key: string): Promise<readonly SessionSkillSuggestion[]> {
    const record = this.sessions.get(key);
    if (!record?.source.listSkills) {
      return [];
    }
    return record.source.listSkills();
  }

  async runSlashCommand(key: string, command: string): Promise<boolean> {
    const record = this.sessions.get(key);
    if (!record?.source.runSlashCommand) {
      return false;
    }
    return record.source.runSlashCommand(command);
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

  private async executePendingUpload(
    record: SessionRecord,
    pendingId: string,
    file: File,
  ): Promise<FileRef | undefined> {
    try {
      const uploaded = await this.fileData.upload(file, {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        onProgress: (fraction) => {
          runInAction(() => {
            const idx = record.model.pendingUploads.findIndex((item) => item.id === pendingId);
            const current = idx >= 0 ? record.model.pendingUploads[idx] : undefined;
            if (current) {
              record.model.pendingUploads[idx] = { ...current, progress: fraction };
            }
          });
        },
      });
      this.dismissUpload(record.model.key, pendingId);
      runInAction(() => {
        if (!record.model.attachments.some((item) => item.fileId === uploaded.fileId)) {
          record.model.attachments.push(uploaded);
        }
      });
      this.persistDraft(record);
      return uploaded;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      runInAction(() => {
        const idx = record.model.pendingUploads.findIndex((item) => item.id === pendingId);
        const current = idx >= 0 ? record.model.pendingUploads[idx] : undefined;
        if (current) {
          record.model.pendingUploads[idx] = { ...current, progress: 1, error: message };
        }
      });
      return undefined;
    }
  }

  private persistDraft(record: SessionRecord): void {
    if (!record.model.editingSubmissionId) {
      record.source.saveDraft?.(snapshotModelDraft(record.model));
    }
  }
}
