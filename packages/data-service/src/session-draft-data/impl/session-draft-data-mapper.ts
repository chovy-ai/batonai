import { z } from 'zod';
import type { SessionComposerDraft } from '../session-draft-data.interface';

const file = z.object({
  fileId: z.string(),
  name: z.string(),
  mimeType: z.string(),
  size: z.number().nonnegative(),
});
const path = z.object({ path: z.string(), kind: z.enum(['file', 'directory']) });
const content = { text: z.string(), files: z.array(file), paths: z.array(path) };
const mentions = z
  .array(z.object({ kind: z.enum(['provider', 'agent']), id: z.string(), name: z.string() }))
  .optional();
const item = z.object({
  ...content,
  references: z
    .array(
      z.object({
        kind: z.literal('session'),
        id: z.string(),
        label: z.string(),
        offset: z.int().nonnegative(),
      }),
    )
    .optional(),
  mentions,
  model: z.string().nullish(),
  reasoningEffort: z.string().nullish(),
  serviceTier: z.string().nullish(),
  permissionMode: z.enum(['default', 'auto', 'full_access']).nullish(),
  kind: z.literal('delegation').optional(),
});
const draft: z.ZodType<SessionComposerDraft> = z.lazy(() =>
  z.object({
    ...content,
    mentions,
    quote: z.string().optional(),
    pastedFileIds: z.array(z.string()).optional(),
    extra: z.unknown().optional(),
    queueEdit: z
      .object({
        submissionId: z.string(),
        revision: z.int().nonnegative(),
        original: draft,
        item,
        pendingSave: z.object({ revision: z.int().nonnegative(), item }).optional(),
        saved: z.boolean().optional(),
      })
      .optional(),
  }),
);
export function mapSessionDraftData(value: unknown): SessionComposerDraft {
  return draft.parse(value);
}

const record = z.object({
  editor: draft.optional(),
  pending: z.array(z.object({ requestId: z.string(), submitOnly: z.boolean(), item })),
});

export function mapSessionDraftRecord(value: unknown): z.output<typeof record> {
  return value && typeof value === 'object' && 'pending' in value
    ? record.parse(value)
    : { editor: mapSessionDraftData(value), pending: [] };
}
