export interface KeyValueRow {
  id: string;
  key: string;
  value: string;
}

type ParseResult =
  | { entries: readonly Pick<KeyValueRow, 'key' | 'value'>[] }
  | { invalidLine: number };

const assignment = /^(?:export[ \t]+)?([a-zA-Z_][a-zA-Z0-9_]*)[ \t]*=[ \t]*(.*)$/u;
const singleQuoted = /^'([^']*)'[ \t]*(?:#.*)?$/u;
const doubleQuoted = /^("(?:[^"\\]|\\.)*")[ \t]*(?:#.*)?$/u;

function readValue(text: string): string | undefined {
  if (text.startsWith("'")) {
    return singleQuoted.exec(text)?.[1];
  }
  if (!text.startsWith('"')) {
    return text.split('#', 1)[0]?.trimEnd() ?? '';
  }
  const quoted = doubleQuoted.exec(text)?.[1];
  if (!quoted) {
    return undefined;
  }
  try {
    return JSON.parse(quoted) as string;
  } catch {
    return undefined;
  }
}

export function parseEnvText(text: string): ParseResult {
  const values = new Map<string, string>();
  const lines = text.split(/\r?\n/u);
  for (const [index, source] of lines.entries()) {
    const line = source.trimStart();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const match = assignment.exec(line);
    const key = match?.[1];
    const value = match ? readValue(match[2] ?? '') : undefined;
    if (!key || value === undefined || values.has(key)) {
      return { invalidLine: index + 1 };
    }
    values.set(key, value);
  }
  return { entries: Array.from(values, ([key, value]) => ({ key, value })) };
}

export function formatEnvText(rows: readonly KeyValueRow[]): string {
  return rows
    .filter(({ key, value }) => key !== '' || value !== '')
    .map(
      ({ key, value }) => `${key}=${/^[\w./:@-]*$/u.test(value) ? value : JSON.stringify(value)}`,
    )
    .join('\n');
}
