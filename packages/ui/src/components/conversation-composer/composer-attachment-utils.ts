import { uiMessages } from '../../i18n/ui-messages';
import type { ComposerAttachment } from './conversation-composer-types';

const IMAGE_URL_EXT_RE = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;

export const CODE_EXTENSIONS = new Set([
  'c',
  'cc',
  'cpp',
  'css',
  'go',
  'h',
  'hpp',
  'html',
  'java',
  'js',
  'json',
  'jsx',
  'kt',
  'md',
  'mjs',
  'proto',
  'py',
  'rb',
  'rs',
  'scss',
  'sh',
  'sql',
  'swift',
  'toml',
  'ts',
  'tsx',
  'xml',
  'yaml',
  'yml',
]);

export function resolveAttachmentKind(
  item: ComposerAttachment,
): 'pasted' | 'image' | 'video' | 'file' {
  if (item.kind) {
    return item.kind;
  }
  if (item.foldedPaste) {
    return 'pasted';
  }
  if (item.mimeType?.startsWith('image/')) {
    return 'image';
  }
  if (item.mimeType?.startsWith('video/')) {
    return 'video';
  }
  return 'file';
}

export function isVideoStreamUrl(url: string): boolean {
  if (url.startsWith('data:image/')) {
    return false;
  }
  const cleanUrl = url.split('#', 1)[0]?.split('?', 1)[0] ?? url;
  return !IMAGE_URL_EXT_RE.test(cleanUrl);
}

export function fileExtension(name: string): string {
  const clean = name.replace(/（[^）]*）$/u, '').trim();
  const dot = clean.lastIndexOf('.');
  if (dot <= 0 || dot === clean.length - 1) {
    return '';
  }
  return clean.slice(dot + 1).toLowerCase();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCharCount(count: number): string {
  return count === 1
    ? uiMessages.t('composerCharCountOne')
    : uiMessages.t('composerCharCount', { count: count.toLocaleString('en-US') });
}

export function formatFileMeta(item: ComposerAttachment): string {
  const parts: string[] = [];
  const ext = fileExtension(item.name);
  if (ext) {
    parts.push(ext.toUpperCase());
  } else if (item.mimeType) {
    const subtype = item.mimeType.split('/')[1];
    if (subtype) {
      parts.push(subtype.toUpperCase());
    }
  }
  if (typeof item.sizeBytes === 'number' && item.sizeBytes > 0) {
    parts.push(formatBytes(item.sizeBytes));
  }
  return parts.join(' · ');
}
