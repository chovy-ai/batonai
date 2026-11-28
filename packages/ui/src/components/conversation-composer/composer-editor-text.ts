import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isLineBreakNode,
  $isTextNode,
  type LexicalNode,
  type NodeKey,
} from 'lexical';

interface Segment {
  text: string;
  code: boolean;
}

function singleBacktick(text: string, index: number) {
  if (text[index] !== '`' || text[index - 1] === '`' || text[index + 1] === '`') {
    return false;
  }
  let slashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === '\\'; i--) {
    slashes++;
  }
  return slashes % 2 === 0;
}

/** Fenced blocks remain raw text, including any template-literal backticks inside them. */
function fencedRanges(text: string) {
  const ranges: { start: number; end: number }[] = [];
  let opened: { start: number; marker: string } | undefined;
  for (const match of text.matchAll(/^ {0,3}(`{3,}|~{3,})([^\n]*)(?:\n|$)/gm)) {
    const marker = match[1] ?? '';
    if (!opened) {
      opened = { start: match.index, marker };
    } else if (
      marker[0] === opened.marker[0] &&
      marker.length >= opened.marker.length &&
      !match[2]?.trim()
    ) {
      ranges.push({ start: opened.start, end: match.index + match[0].length });
      opened = undefined;
    }
  }
  if (opened) {
    ranges.push({ start: opened.start, end: text.length });
  }
  return ranges;
}

/** Recognizes complete single-backtick spans; unfinished, escaped and fenced text stays literal. */
export function composerTextSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  let start = 0;
  const fences = fencedRanges(text);
  for (let i = 0; i < text.length; i++) {
    const fence = fences.find(({ start, end }) => i >= start && i < end);
    if (fence) {
      i = fence.end - 1;
      continue;
    }
    if (!singleBacktick(text, i)) {
      continue;
    }
    let end = i + 1;
    while (end < text.length && text[end] !== '\n' && !singleBacktick(text, end)) {
      end++;
    }
    if (end >= text.length || text[end] === '\n' || end === i + 1) {
      continue;
    }
    if (i > start) {
      segments.push({ text: text.slice(start, i), code: false });
    }
    segments.push({ text: text.slice(i + 1, end), code: true });
    start = end + 1;
    i = end;
  }
  if (start < text.length) {
    segments.push({ text: text.slice(start), code: false });
  }
  return segments;
}

/** Must run in an editor update. The daemon-facing value remains a plain Markdown string. */
export function $composerTextNodes(text: string): LexicalNode[] {
  const nodes: LexicalNode[] = [];
  for (const segment of composerTextSegments(text)) {
    const lines = segment.text.split('\n');
    lines.forEach((line, index) => {
      if (index > 0) {
        nodes.push($createLineBreakNode());
      }
      if (line) {
        const node = $createTextNode(line);
        if (segment.code) {
          node.setFormat('code');
        }
        nodes.push(node);
      }
    });
  }
  return nodes;
}

export function $setComposerText(text: string) {
  $getRoot()
    .clear()
    .append($createParagraphNode().append(...$composerTextNodes(text)));
}

export interface ComposerTextPosition {
  readonly node: LexicalNode;
  readonly start: number;
  readonly contentStart: number;
  readonly end: number;
}
export interface ComposerTextMap {
  readonly value: string;
  readonly nodes: ReadonlyMap<NodeKey, ComposerTextPosition>;
  readonly leaves: readonly ComposerTextPosition[];
}

/** Must run inside editorState.read/update; records raw offsets for native selection mapping. */
export function $composerTextMap(): ComposerTextMap {
  let value = '';
  const nodes = new Map<NodeKey, ComposerTextPosition>();
  const leaves: ComposerTextPosition[] = [];
  const visit = (node: LexicalNode) => {
    const start = value.length;
    let contentStart = start;
    if ($isTextNode(node)) {
      const text = node.getTextContent();
      const code = node.hasFormat('code') && text.length > 0;
      if (code) {
        value += '`';
      }
      contentStart = value.length;
      value += text;
      if (code) {
        value += '`';
      }
    } else if ($isLineBreakNode(node)) {
      value += '\n';
    } else if ($isElementNode(node)) {
      node.getChildren().forEach((child, index) => {
        if (node.getType() === 'root' && index > 0) {
          value += '\n';
        }
        visit(child);
      });
    }
    const position = { node, start, contentStart, end: value.length };
    nodes.set(node.getKey(), position);
    if (!$isElementNode(node)) {
      leaves.push(position);
    }
  };
  visit($getRoot());
  return { value, nodes, leaves };
}
