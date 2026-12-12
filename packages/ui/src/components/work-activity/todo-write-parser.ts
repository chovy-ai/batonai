export interface ParsedTodoItem {
  readonly content: string;
  readonly status: 'pending' | 'in_progress' | 'completed';
  readonly activeForm?: string;
}

export function parseTodoWriteInput(input: unknown): readonly ParsedTodoItem[] | undefined {
  if (!input || typeof input !== 'object') {
    return undefined;
  }
  const raw = (input as { todos?: unknown }).todos;
  if (!Array.isArray(raw) || raw.length === 0) {
    return undefined;
  }
  const items: ParsedTodoItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const record = entry as { content?: unknown; status?: unknown; activeForm?: unknown };
    if (typeof record.content !== 'string' || !record.content.trim()) {
      continue;
    }
    const status =
      record.status === 'completed' || record.status === 'in_progress' ? record.status : 'pending';
    items.push({
      content: record.content.trim(),
      status,
      activeForm: typeof record.activeForm === 'string' ? record.activeForm : undefined,
    });
  }
  return items.length > 0 ? items : undefined;
}
