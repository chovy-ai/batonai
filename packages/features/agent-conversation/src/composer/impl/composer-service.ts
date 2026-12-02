import { Disposable } from '@batonai/bedrock/dispose';
import {
  type ComposerDraft,
  type ConversationReference,
  type FirstSubmissionDraft,
  IAgentConversationDataService,
  IConversationDraftDataService,
  type Provider,
  type Settings,
  type SubmitItem,
} from '@batonai/data-service';
import { ISessionBaseService, type SessionComposerDraft } from '@batonai/session-base';
import { runInAction } from 'mobx';
import { composeSubmission } from '../../common/compose-submission';
import { describeError } from '../../common/conversation-error';
import { defaultSettings } from '../../common/settings';
import type { ComposerSubmission, IComposerModel, IComposerService } from '../composer.interface';
import { ComposerModel } from './composer-model';
import { moveReferences } from './conversation-reference-edits';

const editableSettings = ['model', 'reasoningEffort', 'serviceTier'] as const;
interface Extra {
  references: readonly ConversationReference[];
  dirty: Partial<Settings>;
  settings: Settings;
}
export class ComposerService extends Disposable implements IComposerService {
  static readonly deps = [
    IAgentConversationDataService,
    IConversationDraftDataService,
    ISessionBaseService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly entries = new Map<string, { model: ComposerModel }>();
  constructor(
    private readonly data: IAgentConversationDataService,
    private readonly drafts: IConversationDraftDataService,
    private readonly sessions: ISessionBaseService,
  ) {
    super();
  }
  composer(id: string): IComposerModel {
    return this.entry(id).model;
  }
  init(id: string, settings: Settings): void {
    this.entry(id, settings);
  }
  private entry(id: string, settings = defaultSettings) {
    const retained = this.entries.get(id);
    if (retained) {
      return retained;
    }
    // The common manager is configured before its first read, retaining old conversation drafts.
    const model = new ComposerModel(settings);
    const key = this.key(id);
    this.sessions.initComposer(key, {
      store: {
        read: () => {
          const editor = this.drafts.read(id).editor;
          return editor ? decodeDraft(editor, settings) : undefined;
        },
        save: (_key, draft) =>
          this.drafts.saveEditor(this.idOf(_key), encodeDraft(draft, settings)),
        remove: (_key) => this.drafts.remove(this.idOf(_key)),
      },
      captureExtra: () => this.extra(model),
      restoreExtra: (extra) => {
        const value = extra as Extra | undefined;
        if (model && value) {
          model.references = value.references;
          model.dirty = value.dirty;
          model.settings = value.settings;
        }
      },
      textChanged: (previous, next) => {
        if (model) {
          model.references = moveReferences(model.references, previous, next);
        }
      },
      canSend: () =>
        !model?.savingPermission && new Set(model?.references.map((r) => r.id)).size <= 5,
      canSteer: () => model.text.trim() !== '/compact',
      queueEditSettings: () => model.dirty,
      extend: (item, quote) =>
        composeSubmission({
          content: {
            ...item,
            ...(model.references.length ? { references: model.references } : {}),
          },
          sentSettings: model.dirty,
          quote,
        }),
      restore: (item) => {
        if (!model) {
          return;
        }
        if (model.queueEdit) {
          model.references = item.references ?? [];
          model.dirty = Object.fromEntries(
            editableSettings.filter((k) => item[k] != null).map((k) => [k, item[k]]),
          );
          model.settings = { ...model.settings, ...model.dirty };
        } else {
          const shift = item.text.length + (model.text && item.text ? 1 : 0);
          model.references = [
            ...(item.references ?? []),
            ...model.references.map((r) => ({ ...r, offset: r.offset + shift })),
          ];
        }
      },
      cleared: () => {
        if (model) {
          model.references = [];
        }
      },
    });
    model.core = this.sessions.composer(key);
    const entry = { model };
    this.entries.set(id, entry);
    return entry;
  }
  private key(id: string) {
    return `conversation:${id}`;
  }
  private idOf(key: string) {
    return key.slice('conversation:'.length);
  }
  private extra(model: ComposerModel): Extra {
    return {
      references: model.references,
      dirty: model.dirty,
      settings: model.settings,
    };
  }
  setText(id: string, text: string): void {
    this.entry(id);
    this.sessions.setComposerText(this.key(id), text);
  }
  foldPastedText(id: string, text: string): boolean {
    this.entry(id);
    return this.sessions.foldComposerPaste(this.key(id), text);
  }
  restorePastedText(id: string, key: string): Promise<boolean> {
    this.entry(id);
    return this.sessions.restoreComposerPaste(this.key(id), key);
  }
  addFiles(id: string, files: readonly File[]): void {
    this.entry(id);
    this.sessions.addComposerFiles(this.key(id), files);
  }
  retryAttachment(id: string, key: string): void {
    this.sessions.retryComposerAttachment(this.key(id), key);
  }
  removeAttachment(id: string, key: string): void {
    this.entry(id);
    this.sessions.removeComposerAttachment(this.key(id), key);
  }
  insertReference(id: string, text: string, reference: ConversationReference): void {
    const { model } = this.entry(id);
    if (editorLocked(model)) {
      return;
    }
    runInAction(() => {
      this.sessions.setComposerText(this.key(id), text);
      model.references = [
        ...model.references.filter((r) => r.offset !== reference.offset),
        reference,
      ];
    });
  }
  setQuote(id: string, quote?: string): void {
    this.entry(id);
    this.sessions.setComposerQuote(this.key(id), quote);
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
    this.entry(id);
    return this.sessions.canSendComposer(this.key(id));
  }
  beginQueueEdit(id: string, submissionId: string, revision: number, item: SubmitItem): boolean {
    this.entry(id);
    return this.sessions.beginComposerQueueEdit(this.key(id), submissionId, revision, item);
  }
  prepareQueueEdit(id: string) {
    return this.sessions.prepareComposerQueueEdit(this.key(id));
  }
  finishQueueEdit(id: string, saved: boolean): void {
    this.sessions.finishComposerQueueEdit(this.key(id), saved);
  }
  cancelQueueEdit(id: string): boolean {
    return this.sessions.cancelComposerQueueEdit(this.key(id));
  }
  private captureSubmission(model: ComposerModel): ComposerSubmission {
    return {
      content: {
        text: model.text,
        files: model.attachmentList.flatMap((a) => (a.file ? [a.file] : [])),
        paths: [...model.paths.values()],
        ...(model.references.length ? { references: model.references } : {}),
      },
      sentSettings: model.dirty,
      quote: model.quote,
    };
  }
  take(id: string): ComposerSubmission {
    const { model } = this.entry(id);
    const result = this.captureSubmission(model);
    this.sessions.clearComposer(this.key(id));
    return result;
  }
  stage(
    id: string,
    requestId: string,
    submitOnly: boolean,
    accept?: (item: SubmitItem) => void,
  ): SubmitItem | undefined {
    this.entry(id);
    return this.sessions.stageComposer(
      this.key(id),
      accept ?? ((item) => this.drafts.stage(id, { requestId, item, submitOnly }, true)),
    );
  }
  stageFirst(
    id: string,
    creation: FirstSubmissionDraft['creation'],
  ): FirstSubmissionDraft | undefined {
    const { model } = this.entry(id);
    const first = { creation, submission: this.captureSubmission(model) };
    try {
      this.drafts.saveFirstSubmission(id, first, true);
      this.sessions.clearComposer(this.key(id));
      return first;
    } catch (error) {
      this.sessions.reportError(this.key(id), error);
      return undefined;
    }
  }
  restoreRejectedFirst(id: string, first: FirstSubmissionDraft): void {
    this.restore(id, first.submission.content, first.submission.quote);
    this.drafts.restoreRejectedFirst(
      id,
      encodeDraft(this.sessions.captureComposer(this.key(id)), this.entry(id).model.settings),
    );
  }
  restore(id: string, content: SubmitItem, quote?: string): void {
    const { model } = this.entry(id);
    runInAction(() => {
      this.sessions.restoreComposer(this.key(id), content);
      if (!model.quote && quote) {
        this.sessions.setComposerQuote(this.key(id), quote);
      }
    });
  }
  receiveSettings(id: string, settings: Settings): void {
    const { model } = this.entry(id);
    runInAction(() => {
      const dirty = { ...model.dirty };
      for (const k of editableSettings) {
        if (dirty[k] === settings[k]) {
          delete dirty[k];
        }
      }
      model.dirty = dirty;
      model.settings = { ...settings, ...dirty };
    });
  }
  move(from: string, to: string): void {
    const entry = this.entries.get(from);
    if (!entry) {
      return;
    }
    this.sessions.moveComposer(this.key(from), this.key(to));
    this.entries.delete(from);
    this.entries.set(to, entry);
  }
  release(id: string): void {
    this.sessions.releaseComposer(this.key(id));
    this.entries.delete(id);
  }
  discard(id: string): void {
    this.drafts.remove(id);
    this.release(id);
  }
  override dispose(): void {
    for (const id of this.entries.keys()) {
      this.release(id);
    }
    super.dispose();
  }
}
function editorLocked(model: IComposerModel): boolean {
  return model.savingQueueEdit || model.queueEdit?.saved === true;
}
function decodeDraft(draft: ComposerDraft, settings: Settings): SessionComposerDraft {
  return {
    text: draft.text,
    files: draft.files,
    paths: draft.paths,
    pastedFileIds: draft.pastedFileIds,
    mentions: draft.mentions,
    quote: draft.quote,
    extra: {
      references: draft.references ?? [],
      dirty: draft.dirty,
      settings: { ...settings, ...draft.dirty },
    },
    queueEdit: draft.queueEdit
      ? {
          submissionId: draft.queueEdit.submissionId,
          revision: draft.queueEdit.revision,
          saved: draft.queueEdit.saved,
          pendingSave: draft.queueEdit.pendingSave,
          item: draft.queueEdit.item ?? {
            text: draft.text,
            files: [...draft.files],
            paths: [...draft.paths],
            permissionMode: draft.queueEdit.permissionMode,
          },
          original: decodeDraft(draft.queueEdit.original, draft.queueEdit.originalSettings),
        }
      : undefined,
  };
}
function encodeDraft(draft: SessionComposerDraft, settings: Settings): ComposerDraft {
  const extra = draft.extra as Extra | undefined;
  return {
    text: draft.text,
    files: draft.files,
    paths: draft.paths,
    pastedFileIds: draft.pastedFileIds,
    mentions: draft.mentions,
    references: extra?.references,
    quote: draft.quote,
    dirty: extra?.dirty ?? {},
    queueEdit: draft.queueEdit
      ? {
          submissionId: draft.queueEdit.submissionId,
          revision: draft.queueEdit.revision,
          saved: draft.queueEdit.saved,
          pendingSave: draft.queueEdit.pendingSave,
          permissionMode: draft.queueEdit.item.permissionMode,
          item: draft.queueEdit.item,
          original: encodeDraft(draft.queueEdit.original, settings),
          originalSettings:
            (draft.queueEdit.original.extra as Extra | undefined)?.settings ?? settings,
        }
      : undefined,
  };
}
