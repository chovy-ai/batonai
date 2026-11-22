import type { ConversationReference } from '@batonai/data-service';

/** Moves references across an edit and clears a reference when its visible label was edited. */
export function moveReferences(
  references: readonly ConversationReference[],
  previous: string,
  next: string,
): readonly ConversationReference[] {
  if (!references.length || previous === next) {
    return references;
  }
  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) {
    start++;
  }
  let end = previous.length;
  let nextEnd = next.length;
  while (end > start && nextEnd > start && previous[end - 1] === next[nextEnd - 1]) {
    end--;
    nextEnd--;
  }
  const delta = nextEnd - end;
  return references.flatMap((reference) => {
    const { offset, label } = reference;
    if (offset + label.length + 1 <= start) {
      return [reference];
    }
    if (offset >= end) {
      return [{ ...reference, offset: offset + delta }];
    }
    return [];
  });
}
