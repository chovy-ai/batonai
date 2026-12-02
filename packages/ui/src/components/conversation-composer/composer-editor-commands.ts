import { INLINE_CODE, registerMarkdownShortcuts } from '@lexical/markdown';
import {
  $getSelection,
  $insertNodes,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_CRITICAL,
  COPY_COMMAND,
  CUT_COMMAND,
  DROP_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_ENTER_COMMAND,
  type LexicalEditor,
  PASTE_COMMAND,
  TextNode,
} from 'lexical';
import { $composerSelection } from './composer-editor-selection';
import { $composerTextMap, $composerTextNodes } from './composer-editor-text';
import { composerChipWidth, composerSegmentSpacing } from './composer-inline-metrics';

const mentionStyle =
  'font-family:var(--baton-font-mono);font-size:var(--baton-type-stream-action);font-weight:500;line-height:20px;position:relative;top:var(--baton-composer-chip-baseline-offset);padding:2px 6px 3px;border-radius:var(--baton-radius-composer-chip);background-color:var(--baton-accent-surface);color:var(--baton-accent-text-subtle)';

function isMention(node: ReturnType<TextNode['getNextSibling']>): boolean {
  return $isTextNode(node) && /^@[\p{L}\p{N}_./-]+$/u.test(node.getTextContent());
}

function isChip(node: ReturnType<TextNode['getNextSibling']>): boolean {
  return $isTextNode(node) && (node.hasFormat('code') || isMention(node));
}

function chipStyle(node: TextNode, mention: boolean) {
  const previous = node.getPreviousSibling();
  const next = node.getNextSibling();
  const preGap = $isTextNode(previous) && !/\s$/.test(previous.getTextContent()) ? 2 : 0;
  const postGap = $isTextNode(next) && !isChip(next) && !/^\s/.test(next.getTextContent()) ? 2 : 0;
  return `${mention ? mentionStyle : ''};display:inline-block;box-sizing:border-box;padding-block:0;min-height:20px;width:${composerChipWidth(node.getTextContent())}px;max-width:100%;margin-inline-start:${preGap}px;margin-inline-end:${postGap}px`;
}

function setNodeStyle(node: TextNode, style: string) {
  if (node.getStyle() !== style) {
    node.setStyle(style);
  }
}

function decorateMention(node: TextNode, useSpecSpacing: boolean) {
  if (node.hasFormat('code')) {
    setNodeStyle(node, chipStyle(node, false));
    return;
  }
  const text = node.getTextContent();
  const previous = node.getPreviousSibling();
  const continuation = /^[\p{L}\p{N}_./-]+/u.exec(text)?.[0];
  if (continuation && $isTextNode(previous) && isMention(previous)) {
    const [part] = node.splitText(continuation.length);
    if (part) {
      previous.mergeWithSibling(part);
    }
    return;
  }
  const match = /(?:^|[\s([（【])(@[\p{L}\p{N}_./-]+)/u.exec(text);
  const mentionText = match?.[1];
  if (mentionText === text) {
    setNodeStyle(node, chipStyle(node, true));
    return;
  }
  if (match && mentionText) {
    const start = match.index + match[0].length - mentionText.length;
    const parts = node.splitText(start, start + mentionText.length);
    const mention = parts[start === 0 ? 0 : 1];
    if (mention) {
      setNodeStyle(mention, chipStyle(mention, true));
    }
    return;
  }
  setNodeStyle(
    node,
    useSpecSpacing && (isChip(previous) || isChip(node.getNextSibling()))
      ? composerSegmentSpacing(text)
      : '',
  );
}

function copyPlainText(event: ClipboardEvent | null, cut: boolean) {
  if (!event?.clipboardData) {
    return false;
  }
  const map = $composerTextMap();
  const offsets = $composerSelection(map);
  const selection = $getSelection();
  if (!offsets || offsets.start === offsets.end || !$isRangeSelection(selection)) {
    return false;
  }
  event.preventDefault();
  let { start, end } = offsets;
  for (const position of map.leaves) {
    if ($isTextNode(position.node) && position.node.hasFormat('code')) {
      if (start === position.contentStart) {
        start = position.start;
      }
      if (end === position.end - 1) {
        end = position.end;
      }
    }
  }
  event.clipboardData.setData('text/plain', map.value.slice(start, end));
  if (cut) {
    selection.removeText();
  }
  return true;
}

/** Owns editing commands before the plain-text defaults; submit still bubbles to MessageComposer. */
export function registerComposerCommands(
  editor: LexicalEditor,
  onKeyDown: (event: KeyboardEvent) => void,
) {
  const root = editor.getRootElement();
  const useSpecSpacing = Boolean(root && getComputedStyle(root).fontFamily.includes('PingFang SC'));
  const dispose = [
    editor.registerNodeTransform(TextNode, (node) => {
      decorateMention(node, useSpecSpacing);
    }),
    registerMarkdownShortcuts(editor, [INLINE_CODE]),
    editor.registerCommand(
      PASTE_COMMAND,
      (event) => {
        if (event.defaultPrevented) {
          return true;
        }
        if (!(event instanceof ClipboardEvent) || !$isRangeSelection($getSelection())) {
          return false;
        }
        const text = event.clipboardData?.getData('text/plain');
        if (!text) {
          return false;
        }
        event.preventDefault();
        $insertNodes($composerTextNodes(text));
        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    ),
    editor.registerCommand(
      DROP_COMMAND,
      (event) => event.defaultPrevented,
      COMMAND_PRIORITY_CRITICAL,
    ),
    editor.registerCommand(
      KEY_DOWN_COMMAND,
      (event) => {
        if (
          !event.defaultPrevented &&
          !editor.isComposing() &&
          !event.isComposing &&
          event.keyCode !== 229
        ) {
          onKeyDown(event);
        }
        return event.defaultPrevented;
      },
      COMMAND_PRIORITY_CRITICAL,
    ),
    editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => Boolean(event && (event.metaKey || event.ctrlKey)),
      COMMAND_PRIORITY_CRITICAL,
    ),
    editor.registerCommand(
      COPY_COMMAND,
      (event) => event instanceof ClipboardEvent && copyPlainText(event, false),
      COMMAND_PRIORITY_CRITICAL,
    ),
    editor.registerCommand(
      CUT_COMMAND,
      (event) => event instanceof ClipboardEvent && copyPlainText(event, true),
      COMMAND_PRIORITY_CRITICAL,
    ),
  ];
  return () => {
    for (const cleanup of dispose) {
      cleanup();
    }
  };
}
