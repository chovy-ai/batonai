import { Disposable } from '@batonai/bedrock/dispose';
import {
  type ComposerDraft,
  type ConversationReference,
  type FileRef,
  type FirstSubmissionDraft,
  IAgentConversationDataService,
  IConversationDraftDataService,
  IFileDataService,
  type Provider,
  type Settings,
  type SubmitItem,
} from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { comparer, type IReactionDisposer, reaction, runInAction } from 'mobx';
import { composeSubmission } from '../../common/compose-submission';
import { describeError } from '../../common/conversation-error';
import { conversationCoreMessages } from '../../common/i18n';
import { isPastedAttachment } from '../../common/pasted-attachment';
import { defaultSettings } from '../../common/settings';
import type {
  ComposerAttachment,
  ComposerSubmission,
  IComposerModel,
  IComposerService,
} from '../composer.interface';
import { ComposerModel } from './composer-model';
import { moveReferences } from './conversation-reference-edits';

interface ComposerEntry {
  model: ComposerModel;
  uploads: Map<string, AbortController>;
  stopSaving: IReactionDisposer;
}

const editableSettings = ['model', 'reasoningEffort', 'serviceTier'] as const;

export class ComposerService extends Disposable implements IComposerService {
  static readonly deps = [
    IAgentConversationDataService,
    IFileDataService,
    IHostFileService,
    IConversationDraftDataService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly entries = new Map<string, ComposerEntry>();

  constructor(
    private readonly data: IAgentConversationDataService,
    private readonly files: IFileDataService,
    private readonly host: IHostFileService,
    private readonly drafts: IConversationDraftDataService,
  ) {
    super();
  }

  composer(id: string): IComposerModel {
    return this.entry(id).model;
  }

  init(id: string, settings: Settings): void {
    this.entry(id, settings);
  }

  private entry(id: string, settings = defaultSettings): ComposerEntry {
    const retained = this.entries.get(id);
    if (retained) {
      return retained;
    }
    const model = new ComposerModel(settings);
    this.restoreDraft(id, model);
    const entry = { model, uploads: new Map(), stopSaving: this.observeDraft(id, model) };
    this.entries.set(id, entry);
    return entry;
  }

  private restoreDraft(id: string, model: ComposerModel): void {
    try {
      const { editor } = this.drafts.read(id);
      if (!editor) {
        return;
      }
      this.applyDraft(model, editor, model.settings);
    } catch (error) {
      runInAction(() => {
        model.draftError = describeError(error);
      });
    }
  }

  private observeDraft(id: string, model: ComposerModel): IReactionDisposer {
    return reaction(
      () => this.captureDraft(model),
      (draft) => this.saveDraft(id, model, draft),
      { equals: comparer.structural },
    );
  }

  private captureDraft(model: ComposerModel): ComposerDraft {
    const { text, quote, dirty, attachments, paths, references } = model;
    const saved = [...attachments.values()];
    const pastedFileIds = saved.flatMap(({ file, foldedPaste }) =>
      file && foldedPaste ? [file.fileId] : [],
    );
    return {
      text,
      quote,
      dirty,
      files: saved.flatMap(({ file }) => (file ? [file] : [])),
      paths: [...paths.values()],
      ...(references.length && { references }),
      ...(pastedFileIds.length && { pastedFileIds }),
      ...(model.queueEdit && { queueEdit: model.queueEdit }),
    };
  }

  private saveDraft(id: string, model: ComposerModel, draft: ComposerDraft): void {
    try {
      this.drafts.saveEditor(id, draft);
      runInAction(() => {
        model.draftError = undefined;
      });
    } catch (error) {
      runInAction(() => {
        model.draftError = describeError(error);
      });
    }
  }

  setText(id: string, text: string): void {
    const entry = this.entry(id);
    if (editorLocked(entry.model)) {
      return;
    }
    runInAction(() => {
      entry.model.references = moveReferences(entry.model.references, entry.model.text, text);
      entry.model.text = text;
    });
  }

  foldPastedText(id: string, clipboard: string): boolean {
    const trimmed = clipboard.trim();
    if (!trimmed) {
      return false;
    }
    const text = clipboard.replace(/\r\n?/g, '\n');
    if (trimmed.length < 5000 && text.split('\n', 1001).length <= 1000) {
      return false;
    }
    const entry = this.entry(id);
    if (editorLocked(entry.model)) {
      return false;
    }
    const file = new File([text], conversationCoreMessages.t('pastedFilename'), {
      type: 'text/plain',
    });
    void this.addAttachment(entry, crypto.randomUUID(), file, undefined, text);
    return true;
  }

  async restorePastedText(id: string, key: string): Promise<boolean> {
    const entry = this.entry(id);
    if (editorLocked(entry.model)) {
      return false;
    }
    const attachment = entry.model.attachments.get(key);
    if (!attachment?.foldedPaste) {
      return false;
    }
    try {
      const text =
        attachment.pastedText ??
        (attachment.file ? await this.readPastedText(entry, key, attachment.file.fileId) : '');
      if (
        !text ||
        this.entries.get(id) !== entry ||
        entry.model.attachments.get(key) !== attachment
      ) {
        return false;
      }
      runInAction(() => {
        this.setText(id, [entry.model.text, text].filter(Boolean).join('\n'));
        this.removeAttachment(id, key);
      });
      return true;
    } catch (error) {
      this.updateAttachment(entry, key, { error: describeError(error) });
      return false;
    }
  }

  private async readPastedText(entry: ComposerEntry, key: string, fileId: string): Promise<string> {
    if (entry.uploads.has(key)) {
      return '';
    }
    const controller = new AbortController();
    entry.uploads.set(key, controller);
    try {
      return await (await this.files.readFile(fileId, controller.signal)).text();
    } finally {
      entry.uploads.delete(key);
    }
  }

  insertReference(id: string, text: string, reference: ConversationReference): void {
    const { model } = this.entry(id);
    if (editorLocked(model)) {
      return;
    }
    runInAction(() => {
      const moved = moveReferences(model.references, model.text, text);
      model.references = [...moved.filter(({ offset }) => offset !== reference.offset), reference];
      model.text = text;
    });
  }

  setQuote(id: string, quote?: string): void {
    const { model } = this.entry(id);
    if (editorLocked(model)) {
      return;
    }
    runInAction(() => {
      model.quote = quote?.trim() || undefined;
    });
  }

  addFiles(id: string, files: readonly File[]): void {
    const entry = this.entry(id);
    if (editorLocked(entry.model)) {
      return;
    }
    for (const file of files) {
      const path = this.host.getPathForFile(file);
      const key = crypto.randomUUID();
      if (path && !file.type.startsWith('image/')) {
        if (!file.type) {
          void this.addUnknownPath(entry, key, file, path);
        } else {
          runInAction(() => {
            entry.model.paths.set(key, { path, kind: pathKind(file) });
          });
        }
        continue;
      }
      void this.addAttachment(entry, key, file, path);
    }
  }

  private async addUnknownPath(
    entry: ComposerEntry,
    key: string,
    file: File,
    path: string,
  ): Promise<void> {
    const controller = this.beginAttachment(entry, key, file);
    let kind: 'file' | 'directory' = 'file';
    try {
      await file.slice(0, 1).arrayBuffer();
    } catch {
      kind = 'directory';
    }
    if (!controller.signal.aborted) {
      revokePreviewUrl(entry.model.attachments.get(key)?.previewUrl);
      runInAction(() => {
        entry.model.attachments.delete(key);
        entry.model.paths.set(key, { path, kind });
      });
    }
    entry.uploads.delete(key);
  }

  private beginAttachment(
    entry: ComposerEntry,
    key: string,
    file: File,
    pastedText?: string,
  ): AbortController {
    const controller = new AbortController();
    entry.uploads.set(key, controller);
    const previewUrl = pastedText === undefined ? createMediaPreviewUrl(file) : undefined;
    runInAction(() => {
      entry.model.attachments.set(key, {
        key,
        name: file.name,
        mimeType: file.type,
        size: file.size,
        status: 'uploading',
        progress: 0,
        foldedPaste: pastedText !== undefined,
        pastedText,
        previewText: pastedText !== undefined ? pastedText.slice(0, 240) : undefined,
        charCount: pastedText !== undefined ? pastedText.length : undefined,
        previewUrl,
      });
    });
    if (previewUrl && file.type.startsWith('video/')) {
      probeVideoDuration(previewUrl, (duration) => {
        if (!controller.signal.aborted && entry.model.attachments.has(key)) {
          this.updateAttachment(entry, key, { duration });
        }
      });
    }
    return controller;
  }

  private async addAttachment(
    entry: ComposerEntry,
    key: string,
    file: File,
    path?: string,
    pastedText?: string,
  ): Promise<void> {
    const controller = this.beginAttachment(entry, key, file, pastedText);
    const update = (patch: Partial<ComposerAttachment>) => {
      if (!controller.signal.aborted) {
        this.updateAttachment(entry, key, patch);
      }
    };
    try {
      const stored = path
        ? await this.files.importFile(path)
        : await this.files.upload(file, {
            name: file.name,
            mimeType: file.type,
            signal: controller.signal,
            onProgress: (progress) => update({ progress }),
          });
      update({
        status: 'ready',
        progress: 1,
        pastedText: undefined,
        file: { ...stored, name: file.name },
      });
    } catch (error) {
      update({ status: 'error', error: describeError(error) });
    } finally {
      entry.uploads.delete(key);
    }
  }

  private updateAttachment(
    entry: ComposerEntry,
    key: string,
    patch: Partial<ComposerAttachment>,
  ): void {
    const attachment = entry.model.attachments.get(key);
    if (attachment) {
      runInAction(() => {
        entry.model.attachments.set(key, { ...attachment, ...patch });
      });
    }
  }

  removeAttachment(id: string, key: string): void {
    const entry = this.entry(id);
    if (editorLocked(entry.model)) {
      return;
    }
    entry.uploads.get(key)?.abort();
    revokePreviewUrl(entry.model.attachments.get(key)?.previewUrl);
    runInAction(() => {
      entry.model.attachments.delete(key);
      entry.model.paths.delete(key);
    });
  }

  setSettings(id: string, patch: Partial<Settings>): void {
    const entry = this.entry(id);
    if (editorLocked(entry.model)) {
      return;
    }
    const prior = entry.model.settings;
    runInAction(() => {
      const dirty = { ...entry.model.dirty };
      for (const field of editableSettings) {
        const value = patch[field];
        if (value !== undefined && value !== prior[field]) {
          dirty[field] = value;
        }
      }
      entry.model.dirty = dirty;
      entry.model.settings = { ...prior, ...patch };
      entry.model.settingsError = undefined;
    });
  }

  reportSettingsError(id: string, error: unknown): void {
    const { model } = this.entry(id);
    runInAction(() => {
      model.settingsError = describeError(error);
    });
  }

  async savePermission(
    id: string,
    provider: Provider,
    mode: Settings['permissionMode'],
    draft: boolean,
  ): Promise<boolean> {
    const entry = this.entry(id);
    if (
      editorLocked(entry.model) ||
      entry.model.savingPermission ||
      mode === entry.model.settings.permissionMode
    ) {
      return false;
    }
    runInAction(() => {
      entry.model.savingPermission = true;
      entry.model.settingsError = undefined;
    });
    try {
      await this.data.saveProviderPermission(provider, mode, draft ? undefined : id);
      if (this.entries.get(id) === entry) {
        this.setSettings(id, { permissionMode: mode });
      }
      return true;
    } catch (error) {
      runInAction(() => {
        entry.model.settingsError = describeError(error);
      });
      return false;
    } finally {
      runInAction(() => {
        entry.model.savingPermission = false;
      });
    }
  }

  canSend(id: string): boolean {
    const { text, attachments, paths, savingPermission, references, savingQueueEdit, queueEdit } =
      this.entry(id).model;
    return (
      !savingPermission &&
      !savingQueueEdit &&
      !queueEdit?.saved &&
      Boolean(text.trim() || attachments.size > 0 || paths.size > 0) &&
      attachments.size <= 20 &&
      new Set(references.map(({ id }) => id)).size <= 5 &&
      [...attachments.values()].every(({ status }) => status === 'ready')
    );
  }

  beginQueueEdit(id: string, submissionId: string, revision: number, item: SubmitItem): boolean {
    const { model } = this.entry(id);
    if (model.queueEdit || model.savingPermission || item.kind === 'delegation') {
      return false;
    }
    if (model.attachmentList.some(({ status }) => status !== 'ready')) {
      runInAction(() => {
        model.draftError = { message: conversationCoreMessages.t('queueEditAttachmentsPending') };
      });
      return false;
    }
    const dirty: ComposerDraft['dirty'] = Object.fromEntries(
      editableSettings
        .filter((field) => item[field] !== undefined)
        .map((field) => [field, item[field] ?? '']),
    );
    const editor: ComposerDraft = {
      text: item.text,
      files: item.files,
      paths: item.paths,
      references: item.references,
      dirty,
      queueEdit: {
        submissionId,
        revision,
        original: this.captureDraft(model),
        originalSettings: model.settings,
        permissionMode: item.permissionMode,
      },
    };
    return this.replaceDraft(id, model, editor, model.settings);
  }

  prepareQueueEdit(
    id: string,
  ): { submissionId: string; revision: number; item: SubmitItem } | undefined {
    const { model } = this.entry(id);
    if (!model.queueEdit || !this.canSend(id)) {
      return undefined;
    }
    const { submissionId, revision } = model.queueEdit;
    const item = {
      ...composeSubmission(this.captureSubmission(model)),
      permissionMode: model.queueEdit.permissionMode,
    };
    runInAction(() => {
      model.savingQueueEdit = true;
    });
    return { submissionId, revision, item };
  }

  finishQueueEdit(id: string, saved: boolean): void {
    const { model } = this.entry(id);
    runInAction(() => {
      model.savingQueueEdit = false;
      if (saved && model.queueEdit) {
        model.queueEdit = { ...model.queueEdit, saved: true };
      }
    });
    if (saved) {
      this.cancelQueueEdit(id);
    }
  }

  cancelQueueEdit(id: string): boolean {
    const { model } = this.entry(id);
    if (!model.queueEdit || model.savingQueueEdit) {
      return false;
    }
    const { original, originalSettings } = model.queueEdit;
    return this.replaceDraft(id, model, original, originalSettings);
  }

  private replaceDraft(
    id: string,
    model: ComposerModel,
    editor: ComposerDraft,
    settings: Settings,
  ): boolean {
    try {
      // Persist both drafts before replacing the visible editor or releasing its attachment URLs.
      this.drafts.saveEditor(id, editor);
      for (const controller of this.entries.get(id)?.uploads.values() ?? []) {
        controller.abort();
      }
      this.entries.get(id)?.uploads.clear();
      this.applyDraft(model, editor, settings);
      return true;
    } catch (error) {
      runInAction(() => {
        model.draftError = describeError(error);
      });
      return false;
    }
  }

  private applyDraft(model: ComposerModel, editor: ComposerDraft, settings: Settings): void {
    runInAction(() => {
      this.clearEditor(model);
      model.text = editor.text;
      model.references = editor.references ?? [];
      model.quote = editor.quote;
      model.dirty = editor.dirty;
      model.settings = { ...settings, ...editor.dirty };
      model.queueEdit = editor.queueEdit;
      model.draftError = undefined;
      for (const file of editor.files) {
        this.restoreFile(model, file, editor.pastedFileIds?.includes(file.fileId));
      }
      for (const path of editor.paths) {
        model.paths.set(crypto.randomUUID(), path);
      }
    });
  }

  take(id: string): ComposerSubmission {
    const { model } = this.entry(id);
    const submission = this.captureSubmission(model);
    this.clearEditor(model);
    return submission;
  }

  stage(
    id: string,
    requestId: string,
    submitOnly: boolean,
    accept?: (item: SubmitItem) => void,
  ): SubmitItem | undefined {
    const { model } = this.entry(id);
    const item = composeSubmission(this.captureSubmission(model));
    try {
      if (accept) {
        accept(item);
      } else {
        this.drafts.stage(id, { requestId, item, submitOnly }, true);
      }
      this.clearEditor(model);
      return item;
    } catch (error) {
      runInAction(() => {
        model.draftError = describeError(error);
      });
      return undefined;
    }
  }

  stageFirst(
    id: string,
    creation: FirstSubmissionDraft['creation'],
  ): FirstSubmissionDraft | undefined {
    const { model } = this.entry(id);
    const first = { creation, submission: this.captureSubmission(model) };
    try {
      this.drafts.saveFirstSubmission(id, first, true);
      this.clearEditor(model);
      return first;
    } catch (error) {
      runInAction(() => {
        model.draftError = describeError(error);
      });
      return undefined;
    }
  }

  private captureSubmission(model: ComposerModel): ComposerSubmission {
    const { text, quote, dirty, files, paths, references } = this.captureDraft(model);
    return {
      content: { text, files: [...files], paths: [...paths], ...(references && { references }) },
      sentSettings: dirty,
      quote,
    };
  }

  private clearEditor(model: ComposerModel): void {
    for (const attachment of model.attachments.values()) {
      revokePreviewUrl(attachment.previewUrl);
    }
    runInAction(() => {
      model.text = '';
      model.references = [];
      model.quote = undefined;
      model.attachments.clear();
      model.paths.clear();
    });
  }

  restoreRejectedFirst(id: string, first: FirstSubmissionDraft): void {
    const { model } = this.entry(id);
    const { content, quote } = first.submission;
    runInAction(() => {
      this.restore(id, content, quote);
      try {
        this.drafts.restoreRejectedFirst(id, this.captureDraft(model));
      } catch (error) {
        model.draftError = describeError(error);
      }
    });
  }

  restore(id: string, content: SubmitItem, quote?: string): void {
    const { model } = this.entry(id);
    runInAction(() => {
      const merged = [content.text, model.text].filter(Boolean).join('\n');
      const shift = merged.length - model.text.length;
      model.references = [
        ...(content.references ?? []),
        ...model.references.map((reference) => ({
          ...reference,
          offset: reference.offset + shift,
        })),
      ];
      model.text = merged;
      model.quote ??= quote;
      for (const file of content.files) {
        this.restoreFile(model, file);
      }
      for (const path of content.paths) {
        model.paths.set(crypto.randomUUID(), path);
      }
    });
  }

  private restoreFile(
    model: ComposerModel,
    file: FileRef,
    foldedPaste = isPastedAttachment(file.name),
  ): void {
    const key = crypto.randomUUID();
    model.attachments.set(key, { key, ...file, file, foldedPaste, status: 'ready', progress: 1 });
  }

  receiveSettings(id: string, settings: Settings): void {
    const entry = this.entry(id);
    runInAction(() => {
      const dirty = { ...entry.model.dirty };
      for (const field of editableSettings) {
        if (dirty[field] === settings[field]) {
          delete dirty[field];
        }
      }
      entry.model.dirty = dirty;
      entry.model.settings = { ...settings, ...dirty };
    });
  }

  move(from: string, to: string): void {
    const entry = this.entries.get(from);
    if (entry) {
      this.drafts.saveEditor(to, this.captureDraft(entry.model));
      this.release(to);
      this.entries.delete(from);
      entry.stopSaving();
      entry.stopSaving = this.observeDraft(to, entry.model);
      this.entries.set(to, entry);
    }
  }

  release(id: string): void {
    const entry = this.entries.get(id);
    this.entries.delete(id);
    entry?.stopSaving();
    for (const controller of entry?.uploads.values() ?? []) {
      controller.abort();
    }
    for (const attachment of entry?.model.attachments.values() ?? []) {
      revokePreviewUrl(attachment.previewUrl);
    }
  }

  discard(id: string): void {
    const entry = this.entries.get(id);
    this.release(id);
    try {
      this.drafts.remove(id);
    } catch (error) {
      if (entry) {
        runInAction(() => {
          entry.model.draftError = describeError(error);
        });
      }
    }
  }

  override dispose(): void {
    for (const id of this.entries.keys()) {
      this.release(id);
    }
    super.dispose();
  }
}

function pathKind(file: File): 'directory' | 'file' {
  return file.type === 'application/x-directory' ? 'directory' : 'file';
}

function createMediaPreviewUrl(file: File): string | undefined {
  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
    return undefined;
  }
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return undefined;
  }
  try {
    return URL.createObjectURL(file);
  } catch {
    return undefined;
  }
}

function revokePreviewUrl(url?: string): void {
  if (!url?.startsWith('blob:')) {
    return;
  }
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url);
  }
}

function formatVideoDuration(seconds: number): string | undefined {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return undefined;
  }
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function probeVideoDuration(url: string, onDuration: (duration: string) => void): void {
  if (typeof document === 'undefined') {
    return;
  }
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  const cleanup = () => {
    video.onloadedmetadata = null;
    video.onerror = null;
    video.removeAttribute('src');
    video.load();
  };
  video.onloadedmetadata = () => {
    const formatted = formatVideoDuration(video.duration);
    cleanup();
    if (formatted) {
      onDuration(formatted);
    }
  };
  video.onerror = cleanup;
  video.src = url;
}

function editorLocked(model: ComposerModel): boolean {
  return model.savingQueueEdit || model.queueEdit?.saved === true;
}
