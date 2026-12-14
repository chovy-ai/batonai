import { memo, useMemo } from 'react';
import { cn } from '../../lib/cn';

export interface HighlightedTextProps {
  readonly text: string;
  readonly query: string;
  readonly className?: string;
}

interface TextSegment {
  readonly key: string;
  readonly value: string;
  readonly matched: boolean;
}

function buildSegments(text: string, query: string): readonly TextSegment[] {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);
  if (!text || terms.length === 0) {
    return [{ key: '0', value: text, matched: false }];
  }

  const lower = text.toLowerCase();
  const marks = new Array<boolean>(text.length).fill(false);

  for (const term of terms) {
    let start = 0;
    while (start < lower.length) {
      const idx = lower.indexOf(term, start);
      if (idx === -1) {
        break;
      }
      for (let i = idx; i < idx + term.length; i++) {
        marks[i] = true;
      }
      start = idx + term.length;
    }
  }

  const segments: TextSegment[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const matched = marks[cursor] ?? false;
    let end = cursor + 1;
    while (end < text.length && (marks[end] ?? false) === matched) {
      end++;
    }
    segments.push({
      key: `${cursor}-${end}`,
      value: text.slice(cursor, end),
      matched,
    });
    cursor = end;
  }
  return segments;
}

export const HighlightedText = memo(function HighlightedText({
  text,
  query,
  className,
}: HighlightedTextProps) {
  const segments = useMemo(() => buildSegments(text, query), [query, text]);

  return (
    <span className={className}>
      {segments.map((segment) =>
        segment.matched ? (
          <mark key={segment.key} className={cn('bg-transparent font-semibold text-foreground')}>
            {segment.value}
          </mark>
        ) : (
          <span key={segment.key}>{segment.value}</span>
        ),
      )}
    </span>
  );
});
