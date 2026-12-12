import { Disposable } from '@batonai/bedrock/dispose';
import { type FileRef, IFileDataService, type SubmitItem } from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { comparer, reaction, runInAction } from 'mobx';
import { sameSubmitItem } from '../../common/same-submit-item';
import { sessionComposerMessages } from '../../common/session-composer-messages';
import { describeError } from '../../common/session-error';
import type { ISessionModel } from '../session-base.interface';
import type {
  SessionComposerAttachment,
  SessionComposerDraft,
  SessionComposerOptions,
} from '../session-composer.interface';
import { SessionComposerModel } from './session-composer-model';

interface AttachmentSource {
  readonly file: File;
  readonly path?: string;
}

export class SessionComposerManager extends Disposable {
  static readonly deps = [IFileDataService, IHostFileService] as const;
  readonly model = new SessionComposerModel();
  readonly uploads = new Map<string, AbortController>();
  private readonly attachmentSources = new Map<string, AttachmentSource>();
  private readonly previews = new Map<string, AbortController>();
  disposed = false;
  constructor(
    public key: string,
    readonly options: SessionComposerOptions,
    private readonly files: IFileDataService,
    private readonly host: IHostFileService,
  ) {
    super();
  }
  start(getSession: () => ISessionModel | undefined, onAttachmentStorageChanged: () => void): void {
    try {
      const draft = this.options.store?.read(this.key);
      if (draft) {
        this.apply(draft);
      }
    } catch (error) {
      this.fail(error);
    }
    this._register({
      dispose: reaction(
        () => this.capture(),
        (draft) => {
          this.save(draft);
        },
        { equals: comparer.structural },
      ),
    });
    this._register({
      dispose: reaction(() => this.hasUnstoredAttachments, onAttachmentStorageChanged),
    });
    this._register({
      dispose: reaction(
        () => this.confirmedQueueSaveRevision(getSession()),
        (revision) => {
          if (revision !== undefined) {
            this.reconcileQueueSave(revision);
          }
        },
        { fireImmediately: true },
      ),
    });
  }
  setText(text: string): void {
    if (editorLocked(this.model)) {
      return;
    }
    runInAction(() => {
      this.options.textChanged?.(this.model.text, text);
      this.model.text = text;
      if (!text) {
        this.model.mentions = undefined;
      }
    });
  }
  setMentions(mentions: SubmitItem['mentions']): void {
    if (!editorLocked(this.model)) {
      runInAction(() => {
        this.model.mentions = mentions;
      });
    }
  }
  setQuote(quote?: string): void {
    if (!editorLocked(this.model) && !this.model.queueEdit) {
      runInAction(() => {
        this.model.quote = quote?.trim() || undefined;
      });
    }
  }
  capture(): SessionComposerDraft {
    return {
      text: this.model.text,
      quote: this.model.quote,
      mentions: this.model.mentions,
      files: this.model.attachmentList.flatMap((a) => (a.file ? [a.file] : [])),
      paths: [...this.model.paths.values()],
      pastedFileIds: this.model.attachmentList.flatMap((a) =>
        a.foldedPaste && a.file ? [a.file.fileId] : [],
      ),
      extra: this.options.captureExtra?.(),
      queueEdit: this.model.queueEdit,
    };
  }
  save(draft: SessionComposerDraft): boolean {
    try {
      this.options.store?.save(this.key, draft);
      runInAction(() => {
        this.model.draftError = undefined;
      });
      return true;
    } catch (error) {
      this.fail(error);
      return false;
    }
  }
  fail(error: unknown): void {
    runInAction(() => {
      this.model.draftError = describeError(error);
    });
  }
  get hasUnstoredAttachments(): boolean {
    return Boolean(
      this.options.store &&
        this.model.attachmentList.some((a) => a.status !== 'ready' || this.model.draftError),
    );
  }
  canSend(): boolean {
    const m = this.model;
    return (
      !editorLocked(m) &&
      (this.options.canSend?.() ?? true) &&
      Boolean(m.text.trim() || m.quote || m.attachments.size || m.paths.size) &&
      m.attachments.size <= 20 &&
      m.attachmentList.every((a) => a.status === 'ready')
    );
  }
  canSteer(): boolean {
    if (
      !this.canSend() ||
      this.model.queueEdit ||
      this.model.quote ||
      this.options.canSteer?.() === false
    ) {
      return false;
    }
    const { references, mentions, model, reasoningEffort, serviceTier, permissionMode, kind } =
      this.item();
    return !(
      references?.length ||
      mentions?.length ||
      model != null ||
      reasoningEffort != null ||
      serviceTier != null ||
      permissionMode != null ||
      kind
    );
  }
  item(): SubmitItem {
    const d = this.capture();
    const item = {
      text: d.text,
      files: [...d.files],
      paths: [...d.paths],
      mentions: d.mentions?.filter((mention) => d.text.includes(`@${mention.name}`)),
    };
    if (this.options.extend) {
      return this.options.extend(item, d.quote);
    }
    const quote = d.quote
      ?.split(/\r?\n/)
      .map((line) => `> ${line}`)
      .join('\n');
    return quote ? { ...item, text: `${quote}\n\n${item.text}` } : item;
  }
  stage(accept?: (item: SubmitItem) => void): SubmitItem | undefined {
    if (!this.canSend()) {
      return undefined;
    }
    try {
      const item = this.item();
      accept?.(item);
      if (!accept && !this.save({ text: '', files: [], paths: [] })) {
        return undefined;
      }
      this.clear();
      return item;
    } catch (error) {
      this.fail(error);
      return undefined;
    }
  }
  restore(item: SubmitItem): void {
    runInAction(() => {
      this.model.mentions = [...(item.mentions ?? []), ...(this.model.mentions ?? [])].filter(
        (mention, index, all) =>
          all.findIndex((other) => other.kind === mention.kind && other.id === mention.id) ===
          index,
      );
      this.options.restore?.(item);
      this.model.text = [item.text, this.model.text].filter(Boolean).join('\n');
      for (const file of item.files) {
        this.restoreFile(file);
      }
      for (const path of item.paths) {
        this.model.paths.set(crypto.randomUUID(), path);
      }
    });
  }
  clear(): void {
    this.cancelUploads();
    this.cancelPreviews();
    for (const attachment of this.model.attachments.values()) {
      revokePreviewUrl(attachment.previewUrl);
    }
    runInAction(() => {
      this.model.text = '';
      this.model.quote = undefined;
      this.model.mentions = undefined;
      this.model.attachments.clear();
      this.model.paths.clear();
      this.options.cleared?.();
    });
  }
  apply(draft: SessionComposerDraft): void {
    runInAction(() => {
      this.clear();
      this.model.text = draft.text;
      this.model.quote = draft.quote;
      this.model.mentions = draft.mentions;
      this.options.restoreExtra?.(draft.extra);
      this.model.queueEdit = draft.queueEdit;
      for (const file of draft.files) {
        this.restoreFile(file, draft.pastedFileIds?.includes(file.fileId));
      }
      for (const path of draft.paths) {
        this.model.paths.set(crypto.randomUUID(), path);
      }
    });
  }
  private restoreFile(
    file: FileRef,
    foldedPaste = file.name === '粘贴文本.txt' || file.name === 'pasted-text.txt',
  ): void {
    const key = crypto.randomUUID();
    this.model.attachments.set(key, {
      key,
      ...file,
      file,
      foldedPaste,
      status: 'ready',
      progress: 1,
    });
    if (foldedPaste || isMedia(file.mimeType)) {
      void this.loadPreview(key, file, foldedPaste);
    }
  }
  private async loadPreview(key: string, file: FileRef, foldedPaste: boolean): Promise<void> {
    const controller = new AbortController();
    this.previews.set(key, controller);
    try {
      const blob = await this.files.readFile(file.fileId, controller.signal);
      if (foldedPaste) {
        const text = await blob.text();
        if (!controller.signal.aborted) {
          this.updateAttachment(this, key, {
            previewText: text.slice(0, 240),
            charCount: text.length,
          });
        }
      } else if (!controller.signal.aborted) {
        const previewUrl = createMediaPreviewUrl(blob, file.mimeType);
        this.updateAttachment(this, key, { previewUrl });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.updateAttachment(this, key, { error: describeError(error) });
      }
    } finally {
      this.previews.delete(key);
    }
  }
  private cancelPreviews(): void {
    for (const controller of this.previews.values()) {
      controller.abort();
    }
    this.previews.clear();
  }
  beginQueueEdit(submissionId: string, revision: number, item: SubmitItem): boolean {
    if (
      this.model.queueEdit ||
      item.kind === 'delegation' ||
      this.model.attachmentList.some((a) => a.status !== 'ready')
    ) {
      return false;
    }
    const draft: SessionComposerDraft = {
      text: item.text,
      mentions: item.mentions,
      files: item.files,
      paths: item.paths,
      queueEdit: { submissionId, revision, original: this.capture(), item },
    };
    if (!this.save(draft)) {
      return false;
    }
    runInAction(() => {
      this.apply(draft);
      this.options.restore?.(item);
    });
    return true;
  }
  prepareQueueEdit(
    revision?: number,
  ): { submissionId: string; revision: number; item: SubmitItem } | undefined {
    const edit = this.model.queueEdit;
    if (!edit || !this.canSend()) {
      return undefined;
    }
    const pendingSave = {
      revision: revision ?? edit.revision,
      item: this.queueEditItem(edit.item),
    };
    const queueEdit = { ...edit, pendingSave };
    if (!this.save({ ...this.capture(), queueEdit })) {
      return undefined;
    }
    runInAction(() => {
      this.model.queueEdit = queueEdit;
      this.model.savingQueueEdit = true;
    });
    return { submissionId: edit.submissionId, ...pendingSave };
  }
  private queueEditItem(original: SubmitItem): SubmitItem {
    return {
      ...this.item(),
      permissionMode: original.permissionMode,
      model: original.model,
      reasoningEffort: original.reasoningEffort,
      serviceTier: original.serviceTier,
      ...this.options.queueEditSettings?.(),
    };
  }
  private confirmedQueueSaveRevision(session: ISessionModel | undefined): number | undefined {
    const edit = this.model.queueEdit;
    const pending = edit?.pendingSave;
    if (
      !pending ||
      edit.saved ||
      this.model.savingQueueEdit ||
      session?.sync.status !== 'live' ||
      session.queue.revision <= pending.revision
    ) {
      return undefined;
    }
    const current = session.submissions.get(edit.submissionId);
    if (
      current &&
      current.status === 'queued' &&
      session.queue.submissionIds.includes(edit.submissionId) &&
      sameSubmitItem(current.item, pending.item)
    ) {
      return session.queue.revision;
    }
  }
  private reconcileQueueSave(revision: number): void {
    const edit = this.model.queueEdit;
    if (!edit?.pendingSave) {
      return;
    }
    const { item } = edit.pendingSave;
    if (this.canSend() && sameSubmitItem(this.queueEditItem(edit.item), item)) {
      this.finishQueueEdit(true);
      return;
    }
    const queueEdit = { ...edit, item, revision, pendingSave: undefined };
    if (this.save({ ...this.capture(), queueEdit })) {
      runInAction(() => {
        this.model.queueEdit = queueEdit;
      });
    }
  }
  finishQueueEdit(saved: boolean): void {
    runInAction(() => {
      this.model.savingQueueEdit = false;
      if (saved && this.model.queueEdit) {
        this.model.queueEdit = { ...this.model.queueEdit, saved: true };
      }
    });
    if (saved) {
      this.cancelQueueEdit();
    }
  }
  cancelQueueEdit(): boolean {
    if (!this.model.queueEdit || this.model.savingQueueEdit) {
      return false;
    }
    const draft = this.model.queueEdit.original;
    if (!this.save(draft)) {
      return false;
    }
    this.apply(draft);
    return true;
  }
  move(key: string): void {
    this.options.store?.save(key, this.capture());
    this.key = key;
  }
  discard(): void {
    this.options.store?.remove(this.key);
    this.dispose();
  }
  override dispose(): void {
    this.disposed = true;
    this.cancelPreviews();
    this.cancelUploads();
    for (const a of this.model.attachments.values()) {
      revokePreviewUrl(a.previewUrl);
    }
    super.dispose();
  }
  private cancelUploads(): void {
    for (const controller of this.uploads.values()) {
      controller.abort();
    }
    this.uploads.clear();
    this.attachmentSources.clear();
  }
  foldPastedText(clipboard: string): boolean {
    const trimmed = clipboard.trim();
    if (!trimmed) {
      return false;
    }
    const text = clipboard.replace(/\r\n?/g, '\n');
    if (trimmed.length < 5000 && text.split('\n', 1001).length <= 1000) {
      return false;
    }
    if (editorLocked(this.model)) {
      return false;
    }
    const file = new File([text], sessionComposerMessages.t('pastedFilename'), {
      type: 'text/plain',
    });
    void this.addAttachment(this, crypto.randomUUID(), file, undefined, text);
    return true;
  }

  async restorePastedText(key: string): Promise<boolean> {
    if (editorLocked(this.model)) {
      return false;
    }
    const attachment = this.model.attachments.get(key);
    if (!attachment?.foldedPaste) {
      return false;
    }
    try {
      const text =
        attachment.pastedText ??
        (attachment.file ? await this.readPastedText(this, key, attachment.file.fileId) : '');
      if (!text || this.disposed || editorLocked(this.model) || !this.model.attachments.has(key)) {
        return false;
      }
      runInAction(() => {
        this.setText([this.model.text, text].filter(Boolean).join('\n'));
        this.removeAttachment(key);
      });
      return true;
    } catch (error) {
      this.updateAttachment(this, key, { error: describeError(error) });
      return false;
    }
  }

  private async readPastedText(
    entry: SessionComposerManager,
    key: string,
    fileId: string,
  ): Promise<string> {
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

  addFiles(files: readonly File[]): void {
    if (editorLocked(this.model)) {
      return;
    }
    for (const file of files) {
      const path = this.host.getPathForFile(file);
      const key = crypto.randomUUID();
      if (path && !file.type.startsWith('image/')) {
        if (!file.type) {
          void this.addUnknownPath(this, key, file, path);
        } else {
          runInAction(() => {
            this.model.paths.set(key, { path, kind: pathKind(file) });
          });
        }
        continue;
      }
      void this.addAttachment(this, key, file, path);
    }
  }

  private async addUnknownPath(
    entry: SessionComposerManager,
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
    entry: SessionComposerManager,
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
    entry: SessionComposerManager,
    key: string,
    file: File,
    path?: string,
    pastedText?: string,
  ): Promise<void> {
    const source = { file, path };
    this.attachmentSources.set(key, source);
    const controller = this.beginAttachment(entry, key, file, pastedText);
    await this.uploadAttachment(key, source, controller);
  }

  retryAttachment(key: string): void {
    const source = this.attachmentSources.get(key);
    if (
      editorLocked(this.model) ||
      this.model.attachments.get(key)?.status !== 'error' ||
      !source
    ) {
      return;
    }
    const controller = new AbortController();
    this.uploads.set(key, controller);
    this.updateAttachment(this, key, { status: 'uploading', progress: 0, error: undefined });
    void this.uploadAttachment(key, source, controller);
  }

  private async uploadAttachment(
    key: string,
    { file, path }: AttachmentSource,
    controller: AbortController,
  ): Promise<void> {
    const update = (patch: Partial<SessionComposerAttachment>) => {
      if (!controller.signal.aborted) {
        this.updateAttachment(this, key, patch);
      }
    };
    try {
      const stored = path
        ? await this.files.importFile(path, controller.signal)
        : await this.files.upload(file, {
            name: file.name,
            mimeType: file.type,
            signal: controller.signal,
            onProgress: (progress) => update({ progress }),
          });
      this.attachmentSources.delete(key);
      update({
        status: 'ready',
        progress: 1,
        pastedText: undefined,
        file: { ...stored, name: file.name },
      });
    } catch (error) {
      update({ status: 'error', error: describeError(error) });
    } finally {
      if (this.uploads.get(key) === controller) {
        this.uploads.delete(key);
      }
    }
  }

  private updateAttachment(
    entry: SessionComposerManager,
    key: string,
    patch: Partial<SessionComposerAttachment>,
  ): void {
    const attachment = entry.model.attachments.get(key);
    if (attachment) {
      runInAction(() => {
        entry.model.attachments.set(key, { ...attachment, ...patch });
      });
    }
  }

  removeAttachment(key: string): void {
    if (editorLocked(this.model)) {
      return;
    }
    this.uploads.get(key)?.abort();
    this.attachmentSources.delete(key);
    this.previews.get(key)?.abort();
    revokePreviewUrl(this.model.attachments.get(key)?.previewUrl);
    runInAction(() => {
      this.model.attachments.delete(key);
      this.model.paths.delete(key);
    });
  }
}
function pathKind(file: File): 'directory' | 'file' {
  return file.type === 'application/x-directory' ? 'directory' : 'file';
}

function isMedia(mimeType: string): boolean {
  return mimeType.startsWith('image/') || mimeType.startsWith('video/');
}

function createMediaPreviewUrl(file: Blob, mimeType = file.type): string | undefined {
  if (!isMedia(mimeType)) {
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

function editorLocked(model: SessionComposerModel): boolean {
  return model.savingQueueEdit || model.queueEdit?.saved === true;
}
