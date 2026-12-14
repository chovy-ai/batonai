import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import type {
  ComposerDraft,
  ConversationDraftRecord,
  FirstSubmissionDraft,
  IConversationDraftDataService,
  NewConversationDraft,
  PendingSubmissionDraft,
} from '../contract/conversation-draft-data.interface';

const keyPrefix = 'conversation-input:v1:';
const attachment = z.object({
  resourceId: z.string(),
  name: z.string(),
  mimeType: z.string(),
  size: z.number(),
});
const reference = z.object({
  kind: z.literal('session'),
  id: z.string(),
  label: z.string(),
  offset: z.number().int().nonnegative(),
});
const content = {
  text: z.string(),
  attachments: z.array(attachment),
  references: z.array(reference).optional(),
  mentions: z
    .array(z.object({ kind: z.enum(['provider', 'agent']), id: z.string(), name: z.string() }))
    .optional(),
};
const settings = {
  model: z.string().optional(),
  reasoningEffort: z.string().optional(),
  speed: z.string().optional(),
};
const nullable = z.string().nullish();
const permission = z.enum(['default', 'auto', 'full_access']);
const provider = z.enum(['claude', 'codex', 'antigravity']);
const creation = z.object({
  provider,
  cwd: z.string(),
  settings: z.object({
    model: z.string(),
    reasoningEffort: z.string(),
    speed: z.string(),
    permissionMode: permission,
  }),
  clientRequestId: z.string(),
});
const editor = z.object({
  ...content,
  quote: z.string().optional(),
  dirty: z.object(settings),
  pastedResourceIds: z.array(z.string()).optional(),
});
const item = z.object({
  ...content,
  model: nullable,
  reasoningEffort: nullable,
  speed: nullable,
  permissionMode: permission.nullish(),
});
const recordSchema = z.object({
  sideActivation: creation.optional(),
  editor: editor
    .extend({
      queueEdit: z
        .object({
          submissionId: z.string(),
          revision: z.number().int().nonnegative(),
          original: editor,
          originalSettings: creation.shape.settings,
          saved: z.boolean().optional(),
          permissionMode: permission.nullish(),
          item: item.optional(),
          pendingSave: z.object({ revision: z.number().int().nonnegative(), item }).optional(),
        })
        .optional(),
    })
    .optional(),
  pending: z.array(
    z.object({
      requestId: z.string(),
      submitOnly: z.boolean(),
      item,
    }),
  ),
  newConversation: z
    .object({
      provider,
      cwd: z.string(),
      awaitingProvider: z.boolean().optional(),
    })
    .optional(),
  first: z
    .object({
      creation,
      submission: z.object({
        content: z.object(content),
        sentSettings: z.object(settings),
        quote: z.string().optional(),
      }),
      conversationId: z.string().optional(),
    })
    .optional(),
});

export class ConversationDraftDataService
  extends Disposable
  implements IConversationDraftDataService
{
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  /** A stored draft that no longer matches the schema (an older shape) is dropped. */
  read(key: string): ConversationDraftRecord {
    const raw = this.storage.read(keyPrefix + key);
    if (raw === null) {
      return { pending: [] };
    }
    const parsed = recordSchema.safeParse(parseJson(raw));
    if (!parsed.success) {
      this.remove(key);
      return { pending: [] };
    }
    return parsed.data;
  }

  readOutbox(key: string): readonly PendingSubmissionDraft[] {
    return this.read(key).pending;
  }
  writeOutbox(
    key: string,
    pending: readonly PendingSubmissionDraft[],
    consumeEditor = false,
  ): void {
    const record = this.read(key);
    this.write(key, { ...record, pending, editor: consumeEditor ? undefined : record.editor });
  }
  saveEditor(key: string, editor: ComposerDraft): void {
    const record = this.read(key);
    this.write(key, { ...record, editor });
  }

  stage(key: string, submission: PendingSubmissionDraft, consumeEditor: boolean): void {
    const record = this.read(key);
    const existing = record.pending.filter(({ requestId }) => requestId !== submission.requestId);
    this.write(key, {
      ...record,
      editor: consumeEditor ? undefined : record.editor,
      pending: [...existing, submission],
    });
  }

  saveNewConversation(key: string, newConversation: NewConversationDraft): void {
    this.write(key, { ...this.read(key), newConversation });
  }

  saveFirstSubmission(
    key: string,
    first: FirstSubmissionDraft | undefined,
    consumeEditor = false,
  ): void {
    const record = this.read(key);
    this.write(key, {
      ...record,
      first,
      editor: consumeEditor ? undefined : record.editor,
    });
  }

  saveSideActivation(key: string, sideActivation?: FirstSubmissionDraft['creation']): void {
    this.write(key, { ...this.read(key), sideActivation });
  }

  acknowledge(key: string, requestId: string): void {
    const record = this.read(key);
    const pending = record.pending.filter((entry) => entry.requestId !== requestId);
    if (pending.length !== record.pending.length) {
      this.write(key, { ...record, pending });
    }
  }

  restoreRejectedFirst(key: string, editor: ComposerDraft): void {
    this.write(key, { ...this.read(key), editor, first: undefined });
  }

  remove(key: string): void {
    this.storage.remove(keyPrefix + key);
  }

  private write(key: string, record: ConversationDraftRecord): void {
    const { editor } = record;
    const hasDraft =
      editor &&
      (editor.text ||
        editor.queueEdit ||
        editor.quote ||
        editor.attachments.length ||
        Object.keys(editor.dirty).length);
    if (
      !hasDraft &&
      !record.pending.length &&
      !record.newConversation &&
      !record.first &&
      !record.sideActivation
    ) {
      this.remove(key);
      return;
    }
    this.storage.write(keyPrefix + key, JSON.stringify(record));
  }
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
