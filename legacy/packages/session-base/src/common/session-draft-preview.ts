export interface SessionDraftPreview {
  readonly text: string;
  readonly attachments: number;
  readonly references: number;
}

export function sessionDraftPreview(
  text: string,
  quote: string | undefined,
  attachments: number,
  references = 0,
): SessionDraftPreview | undefined {
  const preview = (text.trim() || quote?.trim() || '').split('\n', 1)[0] ?? '';
  if (!preview && !attachments && !references) {
    return undefined;
  }
  return { text: preview, attachments, references };
}
