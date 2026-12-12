export { sentAttachmentKind } from '@batonai/session-base';
/** Persisted names used by folded-paste drafts. */
export function isPastedAttachment(name: string): boolean {
  return name === '粘贴文本.txt' || name === 'pasted-text.txt';
}
