import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { ComposerInlineMention, type ComposerMentionKind } from './composer-inline-mention';
import type { ComposerSendShortcut } from './composer-primary-actions-helpers';

export const COMPOSER_EDITOR_EXTENSIONS = [
  StarterKit.configure({
    heading: false,
    horizontalRule: false,
    codeBlock: {
      HTMLAttributes: {
        class:
          'my-1.5 overflow-x-auto rounded-lg border border-border/60 bg-code px-3 py-2 font-mono text-xs leading-relaxed text-foreground',
      },
    },
    code: {
      HTMLAttributes: {
        class: 'rounded-sm bg-muted/70 px-1 py-0.5 font-mono text-xs text-foreground',
      },
    },
    bulletList: {
      HTMLAttributes: { class: 'list-disc pl-5' },
    },
    orderedList: {
      HTMLAttributes: { class: 'list-decimal pl-5' },
    },
    blockquote: {
      HTMLAttributes: { class: 'border-l-2 border-border/90 pl-3 text-muted-foreground' },
    },
  }),
  ComposerInlineMention,
];

export const COMPOSER_EDITOR_ATTRIBUTES = {
  'data-testid': 'composer-editor',
  role: 'textbox',
  'aria-multiline': 'true',
  class:
    'composer-tiptap block min-h-[calc(2lh+0.5rem)] max-h-52 overflow-y-auto text-sm leading-relaxed text-foreground outline-none whitespace-pre-wrap break-words',
};

export interface ComposerMentionDescriptor {
  readonly path: string;
  readonly kind: ComposerMentionKind;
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
  fileMentionMap: ReadonlyMap<string, 'file' | 'directory'>,
  skillSet: ReadonlySet<string>,
): string {
  if (
    (fileMentionMap.size === 0 || !line.includes('@')) &&
    (skillSet.size === 0 || !line.includes('/'))
  ) {
    return escapeHtml(line);
  }
  const parts: string[] = [];
  let cursor = 0;
  const matcher = /(^|\s)(@([^\s@]+)|\/([^\s/]+))/g;
  for (let match = matcher.exec(line); match !== null; match = matcher.exec(line)) {
    const leading = match[1] ?? '';
    const fileToken = match[3];
    const skillToken = match[4];
    let resolvedKind: ComposerMentionKind | undefined;
    let resolvedPath = '';
    if (fileToken !== undefined) {
      resolvedKind = fileMentionMap.get(fileToken);
      resolvedPath = fileToken;
    } else if (skillToken !== undefined && skillSet.has(skillToken)) {
      resolvedKind = 'skill';
      resolvedPath = skillToken;
    }
    if (!resolvedKind) {
      continue;
    }
    const tokenStart = match.index + leading.length;
    if (tokenStart > cursor) {
      parts.push(escapeHtml(line.slice(cursor, tokenStart)));
    }
    const prefix = resolvedKind === 'skill' ? '/' : '@';
    parts.push(
      `<span data-composer-mention="true" data-path="${escapeHtml(resolvedPath)}" data-kind="${resolvedKind}">${prefix}${escapeHtml(resolvedPath)}</span>`,
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < line.length) {
    parts.push(escapeHtml(line.slice(cursor)));
  }
  return parts.join('');
}

function buildMentionLookup(
  mentions: readonly ComposerMentionDescriptor[],
  skillNames: readonly string[],
): {
  readonly fileMentionMap: ReadonlyMap<string, 'file' | 'directory'>;
  readonly skillSet: ReadonlySet<string>;
} {
  const fileMentionMap = new Map<string, 'file' | 'directory'>();
  const skillSet = new Set<string>(skillNames);
  for (const item of mentions) {
    if (item.kind === 'skill') {
      skillSet.add(item.path);
    } else {
      fileMentionMap.set(item.path, item.kind);
    }
  }
  return { fileMentionMap, skillSet };
}

export function toComposerEditorHtml(
  value: string,
  mentions: readonly ComposerMentionDescriptor[] = [],
  skillNames: readonly string[] = [],
): string {
  if (!value) {
    return '';
  }
  const { fileMentionMap, skillSet } = buildMentionLookup(mentions, skillNames);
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
    htmlBlocks.push(`<p>${renderInlineWithMentions(line, fileMentionMap, skillSet)}</p>`);
    index += 1;
  }
  return htmlBlocks.join('');
}

function serializeInlineNode(node: ProseMirrorNode): string {
  if (node.type.name === 'composerMention') {
    const path = String(node.attrs.path ?? '');
    return node.attrs.kind === 'skill' ? `/${path}` : `@${path}`;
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
    if (node.type.name === 'composerMention' && node.attrs.kind !== 'skill') {
      const path = String(node.attrs.path ?? '');
      if (path) {
        paths.push(path);
      }
    }
  });
  return paths;
}

export function collectInlineTokens(doc: ProseMirrorNode): string[] {
  const tokens: string[] = [];
  doc.descendants((node) => {
    if (node.type.name === 'composerMention') {
      const path = String(node.attrs.path ?? '');
      if (path) {
        tokens.push(`${String(node.attrs.kind ?? 'file')}:${path}`);
      }
    }
  });
  return tokens;
}

export function syncComposerEditorDomAttributes(
  dom: HTMLElement,
  options: {
    readonly placeholder: string;
    readonly disabled: boolean;
    readonly suggestionListId?: string;
    readonly activeSuggestionId?: string;
  },
): void {
  dom.setAttribute('aria-label', options.placeholder);
  dom.setAttribute('aria-placeholder', options.placeholder);
  dom.setAttribute('data-placeholder', options.placeholder);
  if (options.disabled) {
    dom.setAttribute('aria-readonly', 'true');
  } else {
    dom.removeAttribute('aria-readonly');
  }
  if (!options.disabled && options.suggestionListId) {
    dom.setAttribute('aria-autocomplete', 'list');
    dom.setAttribute('aria-haspopup', 'listbox');
    if (options.activeSuggestionId) {
      dom.setAttribute('aria-controls', options.suggestionListId);
      dom.setAttribute('aria-activedescendant', options.activeSuggestionId);
    } else {
      dom.removeAttribute('aria-controls');
      dom.removeAttribute('aria-activedescendant');
    }
  } else {
    dom.removeAttribute('aria-autocomplete');
    dom.removeAttribute('aria-haspopup');
    dom.removeAttribute('aria-controls');
    dom.removeAttribute('aria-activedescendant');
  }
}

export function isComposerDocSynced(
  doc: ProseMirrorNode,
  value: string,
  mentionPaths: readonly ComposerMentionDescriptor[],
  skillNames: readonly string[],
): boolean {
  if (serializeComposerDoc(doc) !== value) {
    return false;
  }
  const currentTokens = collectInlineTokens(doc);
  const expectedSet = new Set<string>();
  for (const item of mentionPaths) {
    const match =
      item.kind === 'skill' ? value.includes(`/${item.path}`) : value.includes(`@${item.path}`);
    if (match) {
      expectedSet.add(`${item.kind}:${item.path}`);
    }
  }
  for (const name of skillNames) {
    if (value.includes(`/${name}`)) {
      expectedSet.add(`skill:${name}`);
    }
  }
  const currentSet = new Set(currentTokens);
  if (currentSet.size !== expectedSet.size) {
    return false;
  }
  for (const token of expectedSet) {
    if (!currentSet.has(token)) {
      return false;
    }
  }
  return true;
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

export function handleComposerPasteEvent(
  event: ClipboardEvent,
  options: {
    readonly onPasteFiles?: (files: readonly File[]) => void;
    readonly onPasteLargeText?: (text: string) => void;
    readonly shouldCollapse: (text: string) => boolean;
  },
): boolean {
  const clipboard = event.clipboardData;
  if (!clipboard) {
    return false;
  }
  const files = Array.from(clipboard.files ?? []);
  if (files.length > 0 && options.onPasteFiles) {
    event.preventDefault();
    options.onPasteFiles(files);
    return true;
  }
  const text = clipboard.getData('text/plain');
  if (text && options.shouldCollapse(text) && options.onPasteLargeText) {
    event.preventDefault();
    options.onPasteLargeText(text);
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
