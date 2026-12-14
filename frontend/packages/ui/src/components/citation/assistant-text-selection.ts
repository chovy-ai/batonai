import {
  ASSISTANT_CITATION_CONTEXT_LENGTH,
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
} from './assistant-citation-types';

export interface CapturedAssistantSelection {
  readonly source: HTMLElement;
  readonly range: Range;
  readonly selector: {
    readonly text: string;
    readonly start: number;
    readonly end: number;
    readonly prefix: string;
    readonly suffix: string;
  };
}

interface TextSegment {
  readonly node: Text;
  readonly start: number;
  readonly end: number;
}

function isSelectableTextNode(node: Node): node is Text {
  if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue) {
    return false;
  }
  const parent = node.parentElement;
  if (!parent) {
    return false;
  }
  if (parent.closest('[data-thread-find-ignore="true"], button, input, textarea, select')) {
    return false;
  }
  if (typeof getComputedStyle === 'function' && getComputedStyle(parent).userSelect === 'none') {
    return false;
  }
  return true;
}

function collectSourceTextSegments(source: HTMLElement): {
  fullText: string;
  segments: TextSegment[];
} {
  const segments: TextSegment[] = [];
  const walker = source.ownerDocument.createTreeWalker(source, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let fullText = '';

  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    if (!isSelectableTextNode(current)) {
      continue;
    }
    const text = current.nodeValue ?? '';
    if (!text) {
      continue;
    }
    const start = offset;
    offset += text.length;
    fullText += text;
    segments.push({ node: current, start, end: offset });
  }
  return { fullText, segments };
}

function pointOffsetInSource(
  source: HTMLElement,
  container: Node,
  offset: number,
  segments: readonly TextSegment[],
): number {
  const probe = source.ownerDocument.createRange();
  probe.setStart(source, 0);
  probe.setEnd(container, offset);
  let total = 0;
  for (const seg of segments) {
    const cmpEnd = probe.comparePoint(seg.node, seg.node.length);
    if (cmpEnd <= 0) {
      total += seg.node.length;
      continue;
    }
    const cmpStart = probe.comparePoint(seg.node, 0);
    if (cmpStart <= 0) {
      if (seg.node === container) {
        total += offset;
      }
      break;
    }
    break;
  }
  return total;
}

export function isRectVisibleInBounds(
  rect: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom' | 'width' | 'height'>,
  bounds: readonly Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>[],
): boolean {
  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }
  return bounds.every(
    (box) =>
      rect.right > box.left &&
      rect.left < box.right &&
      rect.bottom > box.top &&
      rect.top < box.bottom,
  );
}

export function captureAssistantTextSelection(
  viewport: HTMLElement,
  selection: Selection | null,
): CapturedAssistantSelection | null {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (!viewport.contains(range.commonAncestorContainer)) {
    return null;
  }
  const startEl =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  const endEl =
    range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement;
  const source = startEl?.closest<HTMLElement>('[data-assistant-citation-source]');
  const endSource = endEl?.closest<HTMLElement>('[data-assistant-citation-source]');
  if (!source || source !== endSource || !viewport.contains(source)) {
    return null;
  }

  const { fullText, segments } = collectSourceTextSegments(source);
  const start = pointOffsetInSource(source, range.startContainer, range.startOffset, segments);
  const end = pointOffsetInSource(source, range.endContainer, range.endOffset, segments);
  if (end <= start) {
    return null;
  }
  const text = fullText.slice(start, end);
  if (!text.trim()) {
    return null;
  }

  const prefix = fullText.slice(Math.max(0, start - ASSISTANT_CITATION_CONTEXT_LENGTH), start);
  const suffix = fullText.slice(
    end,
    Math.min(fullText.length, end + ASSISTANT_CITATION_CONTEXT_LENGTH),
  );

  return {
    source,
    range: range.cloneRange(),
    selector: { text, start, end, prefix, suffix },
  };
}

function buildRangeForOffsets(
  doc: Document,
  segments: readonly TextSegment[],
  startOffset: number,
  endOffset: number,
): Range | null {
  let startNode: Text | null = null;
  let startLocal = 0;
  let endNode: Text | null = null;
  let endLocal = 0;

  for (const seg of segments) {
    if (!startNode && seg.end > startOffset) {
      startNode = seg.node;
      startLocal = Math.max(0, startOffset - seg.start);
    }
    if (seg.end >= endOffset) {
      endNode = seg.node;
      endLocal = Math.max(0, endOffset - seg.start);
      break;
    }
  }
  if (!startNode || !endNode) {
    return null;
  }
  const range = doc.createRange();
  range.setStart(startNode, startLocal);
  range.setEnd(endNode, endLocal);
  return range;
}

export function resolveAssistantCitationRange(
  source: HTMLElement,
  citation: Pick<AssistantCitation, 'text' | 'start' | 'end' | 'prefix' | 'suffix'>,
): Range | null {
  const { fullText, segments } = collectSourceTextSegments(source);
  if (!citation.text || segments.length === 0) {
    return null;
  }

  if (
    citation.start >= 0 &&
    citation.end <= fullText.length &&
    fullText.slice(citation.start, citation.end) === citation.text
  ) {
    return buildRangeForOffsets(source.ownerDocument, segments, citation.start, citation.end);
  }

  let bestIndex = -1;
  let bestScore = -1;
  let searchFrom = 0;
  while (searchFrom <= fullText.length) {
    const idx = fullText.indexOf(citation.text, searchFrom);
    if (idx < 0) {
      break;
    }
    let score = 0;
    if (
      citation.prefix &&
      fullText.slice(Math.max(0, idx - citation.prefix.length), idx) === citation.prefix
    ) {
      score += 2;
    }
    const afterIdx = idx + citation.text.length;
    if (
      citation.suffix &&
      fullText.slice(afterIdx, afterIdx + citation.suffix.length) === citation.suffix
    ) {
      score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndex = idx;
    }
    searchFrom = idx + 1;
  }

  if (bestIndex < 0) {
    return null;
  }
  return buildRangeForOffsets(
    source.ownerDocument,
    segments,
    bestIndex,
    bestIndex + citation.text.length,
  );
}

export function findAssistantCitationSourceAnchor(
  root: ParentNode,
  citation: AssistantCitation,
): AssistantCitationSourceAnchor | null {
  const sources = root.querySelectorAll<HTMLElement>('[data-assistant-citation-source]');
  for (const source of sources) {
    if (source.dataset.assistantCitationSource !== citation.messageId) {
      continue;
    }
    const viewport = source.closest<HTMLElement>('[data-assistant-citation-viewport]');
    if (!viewport) {
      continue;
    }
    const range = resolveAssistantCitationRange(source, citation);
    if (range) {
      return { source, range, viewport };
    }
  }
  return null;
}
