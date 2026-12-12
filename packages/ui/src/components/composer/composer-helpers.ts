export const PASTE_COLLAPSE_CHAR_LIMIT = 5000;
export const PASTE_COLLAPSE_LINE_LIMIT = 1000;

export interface ComposerTriggerState {
  readonly kind: 'mention' | 'command';
  readonly query: string;
  readonly startOffset: number;
  readonly endOffset: number;
}

export function shouldCollapsePaste(text: string): boolean {
  if (text.length >= PASTE_COLLAPSE_CHAR_LIMIT) {
    return true;
  }
  let lines = 1;
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === 10) {
      lines += 1;
      if (lines > PASTE_COLLAPSE_LINE_LIMIT) {
        return true;
      }
    }
  }
  return false;
}

export function detectComposerTrigger(
  text: string,
  cursorOffset: number,
): ComposerTriggerState | undefined {
  const safeOffset = Math.max(0, Math.min(cursorOffset, text.length));
  const beforeCursor = text.slice(0, safeOffset);

  const commandMatch = /^\/([^\s/]*)$/.exec(beforeCursor);
  if (commandMatch) {
    return {
      kind: 'command',
      query: commandMatch[1] ?? '',
      startOffset: 0,
      endOffset: safeOffset,
    };
  }

  const mentionMatch = /(?:^|\s)@([^\s@]*)$/.exec(beforeCursor);
  if (mentionMatch) {
    const query = mentionMatch[1] ?? '';
    const tokenLength = query.length + 1;
    return {
      kind: 'mention',
      query,
      startOffset: safeOffset - tokenLength,
      endOffset: safeOffset,
    };
  }

  return undefined;
}

export function replaceComposerTrigger(
  text: string,
  trigger: ComposerTriggerState,
  replacement: string,
): string {
  const prefix = text.slice(0, trigger.startOffset);
  const suffix = text.slice(trigger.endOffset);
  return `${prefix}${replacement}${suffix}`;
}
