import { Disposable } from '@batonai/bedrock/dispose';
import {
  type FileRef,
  IAgentConversationDataService,
  IFileDataService,
  type Settings,
  type SubmitItem,
} from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { defaultSettings } from '../../common/settings';
import type { ComposerAttachment, IComposerModel, IComposerService } from '../composer.interface';
import { ComposerModel } from './composer-model';

interface ComposerEntry {
  model: ComposerModel;
  received: Settings;
  uploads: Map<string, AbortController>;
  permission?: Promise<void>;
}

const editableSettings = ['model', 'reasoningEffort', 'serviceTier'] as const;

export class ComposerService extends Disposable implements IComposerService {
  static readonly deps = [
    IAgentConversationDataService,
    IFileDataService,
    IHostFileService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly entries = new Map<string, ComposerEntry>();

  constructor(
    private readonly data: IAgentConversationDataService,
    private readonly files: IFileDataService,
    private readonly host: IHostFileService,
  ) {
    super();
  }

  composer(id: string): IComposerModel {
    return this.entry(id).model;
  }

  init(id: string, settings: Settings): void {
    if (!this.entries.has(id)) {
      this.entries.set(id, {
        model: new ComposerModel(settings),
        received: settings,
        uploads: new Map(),
      });
    }
  }

  private entry(id: string): ComposerEntry {
    const entry = this.entries.get(id);
    if (entry) {
      return entry;
    }
    const created = {
      model: new ComposerModel(defaultSettings),
      received: defaultSettings,
      uploads: new Map(),
    };
    this.entries.set(id, created);
    return created;
  }

  setText(id: string, text: string): void {
    const entry = this.entry(id);
    if (new TextEncoder().encode(text).length >= 32 * 1024) {
      this.addFiles(id, [new File([text], 'pasted-text.txt', { type: 'text/plain' })]);
      return;
    }
    runInAction(() => {
      entry.model.text = text;
    });
  }

  addFiles(id: string, files: readonly File[]): void {
    const entry = this.entry(id);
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
      runInAction(() => {
        entry.model.attachments.delete(key);
        entry.model.paths.set(key, { path, kind });
      });
    }
    entry.uploads.delete(key);
  }

  private beginAttachment(entry: ComposerEntry, key: string, file: File): AbortController {
    const controller = new AbortController();
    entry.uploads.set(key, controller);
    runInAction(() => {
      entry.model.attachments.set(key, {
        key,
        name: file.name,
        mimeType: file.type,
        size: file.size,
        status: 'uploading',
        progress: 0,
      });
    });
    return controller;
  }

  private async addAttachment(
    entry: ComposerEntry,
    key: string,
    file: File,
    path?: string,
  ): Promise<void> {
    const controller = this.beginAttachment(entry, key, file);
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
      update({ status: 'ready', progress: 1, file: { ...stored, name: file.name } });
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
    entry.uploads.get(key)?.abort();
    runInAction(() => {
      entry.model.attachments.delete(key);
      entry.model.paths.delete(key);
    });
  }

  setSettings(id: string, patch: Partial<Settings>, conversationId?: string): void {
    const entry = this.entry(id);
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
    const mode = patch.permissionMode;
    if (conversationId && mode && mode !== prior.permissionMode) {
      this.updatePermission(conversationId, entry, mode);
    }
  }

  private updatePermission(
    id: string,
    entry: ComposerEntry,
    mode: Settings['permissionMode'],
  ): void {
    const write = (entry.permission ?? Promise.resolve()).then(async () => {
      if (this.entries.get(id) !== entry) {
        return;
      }
      try {
        await this.data.updateSettings(id, { permissionMode: mode });
        entry.received = { ...entry.received, permissionMode: mode };
      } catch (error) {
        if (entry.model.settings.permissionMode === mode) {
          runInAction(() => {
            entry.model.settings = {
              ...entry.model.settings,
              permissionMode: entry.received.permissionMode,
            };
            entry.model.settingsError = describeError(error);
          });
        }
      }
    });
    entry.permission = write;
    void write.then(() => {
      if (entry.permission === write) {
        entry.permission = undefined;
      }
    });
  }

  canSend(id: string): boolean {
    const { text, attachments, paths } = this.entry(id).model;
    return (
      Boolean(text.trim() || attachments.size > 0 || paths.size > 0) &&
      attachments.size <= 20 &&
      [...attachments.values()].every(({ status }) => status === 'ready')
    );
  }

  take(id: string): { content: SubmitItem; sentSettings: Partial<Settings> } {
    const { model } = this.entry(id);
    const { text, dirty } = model;
    const files = [...model.attachments.values()].flatMap(({ file }) => (file ? [file] : []));
    const paths = [...model.paths.values()];
    runInAction(() => {
      model.text = '';
      model.attachments.clear();
      model.paths.clear();
    });
    return { content: { text, files, paths }, sentSettings: dirty };
  }

  restore(id: string, content: SubmitItem): void {
    const { model } = this.entry(id);
    runInAction(() => {
      model.text = [content.text, model.text].filter(Boolean).join('\n');
      for (const file of content.files) {
        this.restoreFile(model, file);
      }
      for (const path of content.paths) {
        model.paths.set(crypto.randomUUID(), path);
      }
    });
  }

  private restoreFile(model: ComposerModel, file: FileRef): void {
    const key = crypto.randomUUID();
    model.attachments.set(key, { key, ...file, file, status: 'ready', progress: 1 });
  }

  receiveSettings(id: string, settings: Settings): void {
    const entry = this.entry(id);
    entry.received = settings;
    runInAction(() => {
      const dirty = { ...entry.model.dirty };
      for (const field of editableSettings) {
        if (dirty[field] === settings[field]) {
          delete dirty[field];
        }
      }
      entry.model.dirty = dirty;
      const permissionMode =
        entry.permission !== undefined
          ? entry.model.settings.permissionMode
          : settings.permissionMode;
      entry.model.settings = { ...settings, ...dirty, permissionMode };
    });
  }

  move(from: string, to: string): void {
    const entry = this.entries.get(from);
    if (entry) {
      this.release(to);
      this.entries.delete(from);
      this.entries.set(to, entry);
    }
  }

  release(id: string): void {
    const entry = this.entries.get(id);
    this.entries.delete(id);
    for (const controller of entry?.uploads.values() ?? []) {
      controller.abort();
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
