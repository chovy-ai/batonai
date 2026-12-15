import { Disposable } from '@batonai/bedrock/dispose';
import {
  type Attachment,
  type ConversationReference,
  IResourceDataService,
  type SubmitInput,
  type WorkspaceEntry,
} from '@batonai/data-service';
import { type AssistantCitation, formatCitationsForPrompt } from '@batonai/ui/components';
import { observable, runInAction } from 'mobx';
import type {
  ComposerSkillSuggestion,
  ComposerSubmission,
  ComposerTarget,
  IComposerModel,
  IComposerService,
} from '../contract/composer.interface';
import { ComposerModel, clearDraft, restoreDraft, snapshotDraft } from './composer-model';

interface ComposerRecord {
  readonly model: ComposerModel;
  readonly target: ComposerTarget;
  readonly pendingFiles: Map<string, File>;
}

export class ComposerService extends Disposable implements IComposerService {
  static readonly deps = [IResourceDataService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly composers = observable.map<string, ComposerRecord>({}, { deep: false });

  constructor(private readonly resourceData: IResourceDataService) {
    super();
  }

  override dispose(): void {
    runInAction(() => {
      this.composers.clear();
    });
    super.dispose();
  }

  open(key: string, target: ComposerTarget): void {
    const model = new ComposerModel(key);
    const saved = target.readDraft?.();
    runInAction(() => {
      if (saved) {
        restoreDraft(model, saved);
      }
      this.composers.set(key, { model, target, pendingFiles: new Map() });
    });
  }

  destroy(key: string): void {
    runInAction(() => {
      this.composers.delete(key);
    });
  }

  composer(key: string): IComposerModel | undefined {
    return this.composers.get(key)?.model;
  }

  setDraftText(key: string, text: string): void {
    this.update(key, (model) => {
      model.draftText = text;
    });
  }

  setQuote(key: string, quote?: string): void {
    this.update(key, (model) => {
      model.quote = quote;
    });
  }

  addCitation(key: string, citation: AssistantCitation, openEditor = false): void {
    this.update(key, (model) => {
      const index = model.citations.findIndex((item) => item.id === citation.id);
      if (index >= 0) {
        model.citations[index] = citation;
      } else {
        model.citations.push(citation);
      }
      if (openEditor) {
        model.editingCitationId = citation.id;
      }
    });
  }

  updateCitationComment(key: string, citationId: string, comment: string): void {
    this.update(key, (model) => {
      const index = model.citations.findIndex((item) => item.id === citationId);
      const current = index >= 0 ? model.citations[index] : undefined;
      if (current) {
        model.citations[index] = { ...current, comment: comment.trim() ? comment : undefined };
      }
    });
  }

  removeCitation(key: string, citationId: string): void {
    this.update(key, (model) => {
      model.citations = model.citations.filter((item) => item.id !== citationId);
      if (model.editingCitationId === citationId) {
        model.editingCitationId = undefined;
      }
    });
  }

  setEditingCitationId(key: string, citationId?: string): void {
    const record = this.composers.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      record.model.editingCitationId = citationId;
    });
  }

  async addFile(key: string, file: File): Promise<Attachment | undefined> {
    const record = this.composers.get(key);
    if (!record) {
      return undefined;
    }
    const pendingId = `upload:${crypto.randomUUID()}`;
    const previewUrl =
      file.type.startsWith('image/') &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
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
    return this.upload(record, pendingId, file);
  }

  async retryUpload(key: string, pendingId: string): Promise<Attachment | undefined> {
    const record = this.composers.get(key);
    const file = record?.pendingFiles.get(pendingId);
    if (!record || !file) {
      return undefined;
    }
    this.patchUpload(record, pendingId, { progress: 0, error: undefined });
    return this.upload(record, pendingId, file);
  }

  dismissUpload(key: string, pendingId: string): void {
    const record = this.composers.get(key);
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

  async addPastedText(key: string, text: string): Promise<Attachment | undefined> {
    if (!this.composers.has(key)) {
      return undefined;
    }
    const uploaded = await this.resourceData.upload(new Blob([text], { type: 'text/plain' }), {
      name: `pasted-${Date.now()}.txt`,
      mimeType: 'text/plain',
    });
    this.update(key, (model) => {
      if (!model.attachments.some((item) => item.resourceId === uploaded.resourceId)) {
        model.attachments.push(uploaded);
      }
      if (!model.pastedResourceIds.includes(uploaded.resourceId)) {
        model.pastedResourceIds.push(uploaded.resourceId);
      }
      model.pastedTextByResourceId = {
        ...model.pastedTextByResourceId,
        [uploaded.resourceId]: text,
      };
    });
    return uploaded;
  }

  removeAttachment(key: string, id: string): void {
    const record = this.composers.get(key);
    if (!record) {
      return;
    }
    if (record.pendingFiles.has(id) || record.model.pendingUploads.some((u) => u.id === id)) {
      this.dismissUpload(key, id);
      return;
    }
    this.update(key, (model) => {
      model.attachments = model.attachments.filter((item) => item.resourceId !== id);
      model.references = model.references.filter((item) => item.id !== id);
      model.pastedResourceIds = model.pastedResourceIds.filter((value) => value !== id);
      if (id in model.pastedTextByResourceId) {
        const next = { ...model.pastedTextByResourceId };
        delete next[id];
        model.pastedTextByResourceId = next;
      }
    });
  }

  addReference(
    key: string,
    reference: Omit<ConversationReference, 'offset'> & { readonly offset?: number },
  ): void {
    this.update(key, (model) => {
      const next: ConversationReference = {
        kind: reference.kind,
        id: reference.id,
        label: reference.label,
        offset: reference.offset ?? model.draftText.length,
      };
      const index = model.references.findIndex((item) => item.id === next.id);
      if (index >= 0) {
        model.references[index] = next;
      } else {
        model.references.push(next);
      }
    });
  }

  async send(key: string): Promise<void> {
    const record = this.composers.get(key);
    if (!record?.model.canSend || record.model.isSending) {
      return;
    }
    const { model, target } = record;
    await this.sending(model, async () => {
      const submission = buildSubmission(model, true);
      const editingId = model.editingSubmissionId;
      if (editingId) {
        if (!target.replaceQueued) {
          return;
        }
        await target.replaceQueued(editingId, submission.input);
        runInAction(() => {
          model.editingSubmissionId = undefined;
          if (model.savedBeforeEdit) {
            restoreDraft(model, model.savedBeforeEdit);
            model.savedBeforeEdit = undefined;
          } else {
            clearSent(model);
          }
        });
        this.persist(record);
        return;
      }
      await target.send(submission);
      runInAction(() => {
        clearSent(model);
      });
      target.clearDraft?.();
    });
  }

  async steer(key: string): Promise<void> {
    const record = this.composers.get(key);
    if (!record?.target.steer) {
      return this.send(key);
    }
    if (!record.model.canSend || record.model.isSending) {
      return;
    }
    const { model, target } = record;
    const steer = record.target.steer.bind(record.target);
    await this.sending(model, async () => {
      await steer(buildSubmission(model, false));
      runInAction(() => {
        clearSent(model);
      });
      target.clearDraft?.();
    });
  }

  startEdit(key: string, submissionId: string, input: SubmitInput): void {
    const record = this.composers.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      const { model } = record;
      if (!model.editingSubmissionId) {
        model.savedBeforeEdit = snapshotDraft(model);
      }
      model.editingSubmissionId = submissionId;
      restoreDraft(model, {
        text: input.text,
        attachments: input.attachments,
        pastedResourceIds: [],
      });
    });
  }

  cancelEdit(key: string): void {
    const record = this.composers.get(key);
    if (!record?.model.editingSubmissionId) {
      return;
    }
    runInAction(() => {
      const { model } = record;
      model.editingSubmissionId = undefined;
      if (model.savedBeforeEdit) {
        restoreDraft(model, model.savedBeforeEdit);
        model.savedBeforeEdit = undefined;
      } else {
        clearDraft(model);
      }
    });
    this.persist(record);
  }

  async listWorkspaceDirectory(key: string, path: string): Promise<readonly WorkspaceEntry[]> {
    const target = this.composers.get(key)?.target;
    return target?.listWorkspaceDirectory ? target.listWorkspaceDirectory(path) : [];
  }

  async listSkills(key: string): Promise<readonly ComposerSkillSuggestion[]> {
    const target = this.composers.get(key)?.target;
    return target?.listSkills ? target.listSkills() : [];
  }

  async runSlashCommand(key: string, command: string): Promise<boolean> {
    const target = this.composers.get(key)?.target;
    return target?.runSlashCommand ? target.runSlashCommand(command) : false;
  }

  /** Applies a draft change and saves the draft. */
  private update(key: string, change: (model: ComposerModel) => void): void {
    const record = this.composers.get(key);
    if (!record) {
      return;
    }
    runInAction(() => {
      change(record.model);
    });
    this.persist(record);
  }

  private async sending(model: ComposerModel, work: () => Promise<void>): Promise<void> {
    runInAction(() => {
      model.isSending = true;
    });
    try {
      await work();
    } finally {
      runInAction(() => {
        model.isSending = false;
      });
    }
  }

  private async upload(
    record: ComposerRecord,
    pendingId: string,
    file: File,
  ): Promise<Attachment | undefined> {
    try {
      const uploaded = await this.resourceData.upload(file, {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        onProgress: (progress) => {
          this.patchUpload(record, pendingId, { progress });
        },
      });
      this.dismissUpload(record.model.key, pendingId);
      this.update(record.model.key, (model) => {
        if (!model.attachments.some((item) => item.resourceId === uploaded.resourceId)) {
          model.attachments.push(uploaded);
        }
      });
      return uploaded;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.patchUpload(record, pendingId, { progress: 1, error: message });
      return undefined;
    }
  }

  private patchUpload(
    record: ComposerRecord,
    pendingId: string,
    patch: { readonly progress: number; readonly error?: string },
  ): void {
    runInAction(() => {
      const index = record.model.pendingUploads.findIndex((item) => item.id === pendingId);
      const current = index >= 0 ? record.model.pendingUploads[index] : undefined;
      if (current) {
        record.model.pendingUploads[index] = { ...current, ...patch };
      }
    });
  }

  private persist(record: ComposerRecord): void {
    if (!record.model.editingSubmissionId) {
      record.target.saveDraft?.(snapshotDraft(record.model));
    }
  }
}

/** The prompt carries citations, or else the quote, ahead of the typed text. */
function buildSubmission(model: ComposerModel, withReferences: boolean): ComposerSubmission {
  const citations = [...model.citations];
  const displayText = model.draftText;
  const text =
    citations.length > 0
      ? formatCitationsForPrompt(citations, displayText)
      : model.quote
        ? `> ${model.quote}\n\n${displayText}`
        : displayText;
  const input: SubmitInput = {
    text,
    attachments: [...model.attachments],
    ...(withReferences && model.references.length > 0 ? { references: [...model.references] } : {}),
  };
  return { input, citations, displayText };
}

function clearSent(model: ComposerModel): void {
  clearDraft(model);
  model.citations = [];
  model.editingCitationId = undefined;
}
