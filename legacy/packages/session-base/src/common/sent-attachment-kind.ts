/** These are the persisted names used by both current and earlier folded-paste drafts. */
export function isPastedAttachment(name: string): boolean {
  return name === '粘贴文本.txt' || name === 'pasted-text.txt';
}

export function sentAttachmentKind(file: { readonly name: string; readonly mimeType: string }) {
  if (isPastedAttachment(file.name)) {
    return 'pasted';
  }
  if (file.mimeType.startsWith('image/')) {
    return 'image';
  }
  if (file.mimeType.startsWith('video/')) {
    return 'video';
  }
  return 'file';
}
