import {
  $createRangeSelection,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  type PointType,
} from 'lexical';
import { $composerTextMap, type ComposerTextMap } from './composer-editor-text';

function pointOffset(point: PointType, map: ComposerTextMap): number {
  const position = map.nodes.get(point.key);
  if (!position) {
    return map.value.length;
  }
  if (point.type === 'text') {
    return position.contentStart + point.offset;
  }
  const node = position.node;
  if ($isElementNode(node)) {
    const child = node.getChildAtIndex(point.offset);
    return child ? (map.nodes.get(child.getKey())?.start ?? position.end) : position.end;
  }
  return position.start;
}

export function $composerSelection(map: ComposerTextMap) {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) {
    return undefined;
  }
  const anchor = pointOffset(selection.anchor, map);
  const focus = pointOffset(selection.focus, map);
  return { start: Math.min(anchor, focus), end: Math.max(anchor, focus) };
}

function setPoint(point: PointType, offset: number, map: ComposerTextMap) {
  const bounded = Math.max(0, Math.min(offset, map.value.length));
  const leaf = map.leaves.find((entry) => bounded <= entry.end) ?? map.leaves.at(-1);
  if (leaf && $isTextNode(leaf.node)) {
    const parent = leaf.node.getParent();
    if (parent && leaf.node.hasFormat('code') && (bounded === leaf.start || bounded === leaf.end)) {
      point.set(
        parent.getKey(),
        leaf.node.getIndexWithinParent() + (bounded === leaf.end ? 1 : 0),
        'element',
      );
      return;
    }
    point.set(
      leaf.node.getKey(),
      Math.max(0, Math.min(bounded - leaf.contentStart, leaf.node.getTextContentSize())),
      'text',
    );
    return;
  }
  if (leaf) {
    const parent = leaf.node.getParent();
    if (parent) {
      point.set(
        parent.getKey(),
        leaf.node.getIndexWithinParent() + (bounded > leaf.start ? 1 : 0),
        'element',
      );
      return;
    }
  }
  const paragraph = $getRoot().getFirstChild();
  point.set(paragraph?.getKey() ?? $getRoot().getKey(), 0, 'element');
}

/** The selection uses raw offsets; delimiter characters map to the nearest visible code boundary. */
export function $setComposerSelection(start: number, end: number) {
  const map = $composerTextMap();
  const selection = $createRangeSelection();
  setPoint(selection.anchor, start, map);
  setPoint(selection.focus, end, map);
  $setSelection(selection);
}
