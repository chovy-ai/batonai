import type { IItemModel } from '../../agent-conversation/agent-conversation.interface';

/** Read provider-owned inputs without coercing objects into visible strings. */
export function toolInputText(input: unknown, ...keys: readonly string[]): string | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return undefined;
  }
  const fields = input as Record<string, unknown>;
  for (const key of keys) {
    const value = fields[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

export function toolTarget(item: IItemModel): string | undefined {
  const { input } = item.data;
  if (/grep|search|glob/i.test(item.data.tool ?? '')) {
    return toolInputText(input, 'pattern', 'query', 'path');
  }
  return toolInputText(input, 'file_path', 'path', 'url', 'command');
}

export function toolDuration(item: IItemModel): string | undefined {
  return formatToolDuration(item.data.durationMs ?? item.data.elapsedMs);
}

export function formatToolDuration(milliseconds: number | undefined): string | undefined {
  if (milliseconds === undefined || !Number.isFinite(milliseconds) || milliseconds < 0) {
    return undefined;
  }
  return milliseconds < 1000
    ? `${Math.round(milliseconds)}ms`
    : `${Number((milliseconds / 1000).toFixed(1))}s`;
}

export function reasoningPreview(text: string): string {
  return (
    text
      .split('\n')
      .find((line) => line.trim())
      ?.replace(/^#+\s*|\*\*/g, '')
      .trim() ?? ''
  );
}

export function reasoningBody(text: string): string {
  return text.replace(/^\s*(?:\*\*[^\n]+\*\*|#+\s+[^\n]+)\s*\n+/, '');
}

export function structuredToolText(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

/** Metrics are shown only when present in the provider input/result. */
export function toolMetric(item: IItemModel): string | undefined {
  const input = item.data.input;
  if (/^read$/i.test(item.data.tool ?? '') && input && typeof input === 'object') {
    const { offset, limit } = input as Record<string, unknown>;
    if (typeof offset === 'number' && typeof limit === 'number' && offset > 0 && limit > 0) {
      return `L${offset}–${offset + limit - 1}`;
    }
  }
  const result = item.output || (typeof item.data.result === 'string' ? item.data.result : '');
  return /^\d+ (?:matches|files)$/.test(result.trim()) ? result.trim() : toolDuration(item);
}
