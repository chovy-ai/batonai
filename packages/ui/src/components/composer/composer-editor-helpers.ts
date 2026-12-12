import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { ComposerInlineMention } from './composer-inline-mention';
import type { ComposerSendShortcut } from './composer-primary-actions-helpers';

export const COMPOSER_EDITOR_EXTENSIONS = [
  StarterKit.configure({
    heading: false,
    horizontalRule: false,
    codeBlock: {
      HTMLAttributes: {
        class:
          'my-1.5 overflow-x-auto rounded-lg border border-border/80 bg-code px-3 py-2 font-mono text-xs leading-relaxed text-foreground',
      },
    },
    code: {
      HTMLAttributes: {
        class: 'rounded-sm bg-muted px-1 py-0.5 font-mono text-xs text-foreground',
      },
    },
    bulletList: {
      HTMLAttributes: { class: 'list-disc pl-5' },
    },
    orderedList: {
      HTMLAttributes: { class: 'list-decimal pl-5' },
    },
    blockquote: {
      HTMLAttributes: { class: 'border-l-2 border-border pl-3 text-muted-foreground' },
    },
  }),
  ComposerInlineMention,
];

export const COMPOSER_EDITOR_ATTRIBUTES = {
  role: 'textbox',
  'aria-multiline': 'true',
  class:
    'min-h-[52px] max-h-52 overflow-y-auto px-4 pt-3.5 pb-2 text-sm leading-relaxed text-foreground outline-none whitespace-pre-wrap break-words',
};

export interface ComposerMentionDescriptor {
  readonly path: string;
  readonly kind: 'file' | 'directory';
}

const TRIGGER_KEY_MAP: Readonly<Record<string, 'up' | 'down' | 'accept' | 'close'>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  Enter: 'accept',
  Tab: 'accept',
  Escape: 'close',
};

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderInlineWithMentions(
  line: string,
  mentionMap: ReadonlyMap<string, 'file' | 'directory'>,
): string {
  if (mentionMap.size === 0 || !line.includes('@')) {
    return escapeHtml(line);
  }
  const parts: string[] = [];
  let cursor = 0;
  const matcher = /@([^\s@]+)/g;
  for (let match = matcher.exec(line); match !== null; match = matcher.exec(line)) {
    const token = match[1] ?? '';
    const kind = mentionMap.get(token);
    if (!kind) {
      continue;
    }
    const start = match.index;
    if (start > cursor) {
      parts.push(escapeHtml(line.slice(cursor, start)));
    }
    parts.push(
      `<span data-composer-mention="true" data-path="${escapeHtml(token)}" data-kind="${kind}">@${escapeHtml(token)}</span>`,
    );
    cursor = start + match[0].length;
  }
  if (cursor < line.length) {
    parts.push(escapeHtml(line.slice(cursor)));
  }
  return parts.join('');
}

export function toComposerEditorHtml(
  value: string,
  mentions: readonly ComposerMentionDescriptor[] = [],
): string {
  if (!value) {
    return '';
  }
  const mentionMap = new Map(mentions.map((item) => [item.path, item.kind] as const));
  const lines = value.split('\n');
  const htmlBlocks: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? '').startsWith('```')) {
        codeLines.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      const classAttr = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      htmlBlocks.push(`<pre><code${classAttr}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }
    htmlBlocks.push(`<p>${renderInlineWithMentions(line, mentionMap)}</p>`);
    index += 1;
  }
  return htmlBlocks.join('');
}

function serializeInlineNode(node: ProseMirrorNode): string {
  if (node.type.name === 'composerMention') {
    return `@${String(node.attrs.path ?? '')}`;
  }
  if (node.type.name === 'hardBreak') {
    return '\n';
  }
  if (!node.isText) {
    return '';
  }
  let text = node.text ?? '';
  for (const mark of node.marks) {
    if (mark.type.name === 'code') {
      text = `\`${text}\``;
    } else if (mark.type.name === 'bold') {
      text = `**${text}**`;
    } else if (mark.type.name === 'italic') {
      text = `*${text}*`;
    } else if (mark.type.name === 'strike') {
      text = `~~${text}~~`;
    }
  }
  return text;
}

function serializeBlockChildren(parent: ProseMirrorNode): string {
  const parts: string[] = [];
  parent.forEach((child) => {
    parts.push(serializeInlineNode(child));
  });
  return parts.join('');
}

export function serializeComposerDoc(doc: ProseMirrorNode): string {
  const blocks: string[] = [];
  doc.forEach((node) => {
    if (node.type.name === 'codeBlock') {
      const lang = String(node.attrs.language ?? '').trim();
      blocks.push(`\`\`\`${lang}\n${node.textContent}\n\`\`\``);
      return;
    }
    if (node.type.name === 'bulletList') {
      const items: string[] = [];
      node.forEach((item) => {
        items.push(`- ${item.textContent}`);
      });
      blocks.push(items.join('\n'));
      return;
    }
    if (node.type.name === 'orderedList') {
      const items: string[] = [];
      let num = Number(node.attrs.start ?? 1);
      node.forEach((item) => {
        items.push(`${num}. ${item.textContent}`);
        num += 1;
      });
      blocks.push(items.join('\n'));
      return;
    }
    if (node.type.name === 'blockquote') {
      blocks.push(`> ${node.textContent}`);
      return;
    }
    blocks.push(serializeBlockChildren(node));
  });
  return blocks.join('\n');
}

export function collectMentionPaths(doc: ProseMirrorNode): string[] {
  const paths: string[] = [];
  doc.descendants((node) => {
    if (node.type.name === 'composerMention') {
      const path = String(node.attrs.path ?? '');
      if (path) {
        paths.push(path);
      }
    }
  });
  return paths;
}

export interface ComposerKeyDownContext {
  readonly event: KeyboardEvent;
  readonly triggerOpen: boolean;
  readonly sendShortcut: ComposerSendShortcut;
  readonly isEmpty: boolean;
  readonly isMultiline: boolean;
  readonly isEditing: boolean;
  readonly onNavigate: (direction: 'up' | 'down' | 'accept' | 'close') => boolean;
  readonly onSubmit: () => void;
  readonly onAlternateSubmit?: () => void;
  readonly onRecallLatest?: () => boolean;
  readonly onCancelEdit?: () => void;
}

function handleEnterKey(ctx: ComposerKeyDownContext): boolean {
  const { event, sendShortcut, isMultiline, onSubmit, onAlternateSubmit } = ctx;
  const isModifier = event.metaKey || event.ctrlKey;
  if (event.altKey && !event.shiftKey && onAlternateSubmit) {
    event.preventDefault();
    onAlternateSubmit();
    return true;
  }
  if (sendShortcut === 'enter' && isModifier && !event.shiftKey && onAlternateSubmit) {
    event.preventDefault();
    onAlternateSubmit();
    return true;
  }
  if (event.shiftKey) {
    return false;
  }
  const shouldSend =
    isModifier ||
    sendShortcut === 'enter' ||
    (sendShortcut === 'single_line_enter' && !isMultiline);
  if (shouldSend) {
    event.preventDefault();
    onSubmit();
    return true;
  }
  return false;
}

export function handleComposerPromptKeyDown(ctx: ComposerKeyDownContext): boolean {
  const { event, triggerOpen, isEmpty, isEditing, onNavigate, onRecallLatest, onCancelEdit } = ctx;
  if (event.isComposing || event.keyCode === 229) {
    return false;
  }
  const triggerDir = triggerOpen ? TRIGGER_KEY_MAP[event.key] : undefined;
  if (triggerDir && onNavigate(triggerDir)) {
    event.preventDefault();
    return true;
  }
  if (event.key === 'Escape' && isEditing && onCancelEdit) {
    event.preventDefault();
    onCancelEdit();
    return true;
  }
  if (
    event.key === 'ArrowUp' &&
    isEmpty &&
    !event.shiftKey &&
    !event.altKey &&
    !event.metaKey &&
    !event.ctrlKey &&
    onRecallLatest?.()
  ) {
    event.preventDefault();
    return true;
  }
  if (event.key === 'Enter') {
    return handleEnterKey(ctx);
  }
  return false;
}
