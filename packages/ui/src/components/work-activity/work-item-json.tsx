import { Fragment, memo, useMemo } from 'react';

export interface WorkItemJsonBlockProps {
  readonly label?: string;
  readonly value: unknown;
}

function serializeValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

function splitBreakableChunks(text: string): readonly string[] {
  const chunks: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === ',' || ch === ':' || ch === '/') {
      chunks.push(text.slice(start, i + 1));
      start = i + 1;
    }
  }
  if (start < text.length) {
    chunks.push(text.slice(start));
  }
  return chunks;
}

export const WorkItemJsonBlock = memo(function WorkItemJsonBlock({
  label,
  value,
}: WorkItemJsonBlockProps) {
  const rendered = useMemo(() => {
    const chunks = splitBreakableChunks(serializeValue(value));
    return chunks.map((chunk, index) => (
      <Fragment key={`${index}:${chunk.slice(0, 8)}`}>
        {chunk}
        {index < chunks.length - 1 ? <wbr /> : null}
      </Fragment>
    ));
  }, [value]);

  return (
    <div data-slot="work-item-json-block" className="flex min-w-0 flex-col gap-1">
      {label ? (
        <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
      ) : null}
      <pre className="max-h-56 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-lg bg-secondary/50 px-2.5 py-2 font-mono text-2xs leading-snug text-muted-foreground dark:bg-input/20">
        <code>{rendered}</code>
      </pre>
    </div>
  );
});
