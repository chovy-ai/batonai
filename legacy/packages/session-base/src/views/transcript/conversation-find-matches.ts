import { conversationSearchText } from '@batonai/ui';
import type { ISessionModel, TurnRow } from '../../session-base/session-base.interface';

export interface ConversationFindMatch {
  readonly turnId: string;
  readonly bodyId: string;
  readonly occurrence: number;
}

const renderedText = new WeakMap<object, { readonly source: string; readonly text: string }>();

function markdownText(key: object, source: string): string {
  const cached = renderedText.get(key);
  if (cached?.source === source) {
    return cached.text;
  }
  const text = conversationSearchText(source);
  renderedText.set(key, { source, text });
  return text;
}

export function conversationFindPattern(query: string): RegExp | undefined {
  const terms = query.trim().split(/\s+/);
  if (!terms[0]) {
    return undefined;
  }
  const pattern = terms
    .map((term) =>
      Array.from(term, (character) => {
        if (character === "'" || character === '’') {
          return "['’]";
        }
        if (character === 'i' || character === 'I' || character === 'İ') {
          return '[iİ]';
        }
        return character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join(''),
    )
    .join('\\s+');
  return new RegExp(pattern, 'giu');
}

function findableBody(session: ISessionModel, row: TurnRow): string | undefined {
  if (row.type === 'user_message') {
    const message = session.messages.get(row.id)?.message;
    if (message && message.kind !== 'delegation') {
      return message.paths.length ? message.text : markdownText(message, message.text);
    }
  } else if (row.type === 'assistant_text') {
    const item = session.items.get(row.id);
    if (item?.kind === 'assistant_text') {
      return markdownText(item, item.text);
    }
  }
}

/** Only message bodies hydrated in the selected history window are searchable. */
export function conversationFindMatches(
  session: ISessionModel | undefined,
  turnIds: readonly string[],
  pattern: RegExp | undefined,
): ConversationFindMatch[] {
  if (!session || !pattern) {
    return [];
  }
  const matches: ConversationFindMatch[] = [];
  for (const turnId of turnIds) {
    for (const row of session.turns.get(turnId)?.rows ?? []) {
      if (row.type !== 'user_message' && row.type !== 'assistant_text') {
        continue;
      }
      const text = findableBody(session, row);
      if (!text) {
        continue;
      }
      let occurrence = 0;
      for (const _match of text.matchAll(pattern)) {
        matches.push({ turnId, bodyId: row.id, occurrence: occurrence++ });
      }
    }
  }
  return matches;
}

export function sameFindMatch(
  first: ConversationFindMatch,
  second: ConversationFindMatch | undefined,
): boolean {
  return (
    first.turnId === second?.turnId &&
    first.bodyId === second.bodyId &&
    first.occurrence === second.occurrence
  );
}

export function conversationFindRange(
  body: Element,
  pattern: RegExp,
  occurrence: number,
): Range | undefined {
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes: { node: Node; start: number; end: number }[] = [];
  let text = '';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent || node.parentElement?.closest('button,[aria-hidden="true"]')) {
      continue;
    }
    const start = text.length;
    text += node.textContent;
    nodes.push({ node, start, end: text.length });
  }
  const match = Array.from(text.matchAll(pattern))[occurrence];
  if (!match) {
    return undefined;
  }
  const end = match.index + match[0].length;
  const first = nodes.find((entry) => entry.end > match.index);
  const last = nodes.find((entry) => entry.end >= end);
  if (!first || !last) {
    return undefined;
  }
  const range = document.createRange();
  range.setStart(first.node, match.index - first.start);
  range.setEnd(last.node, end - last.start);
  return range;
}
