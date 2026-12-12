import { Children, type CSSProperties, type MouseEvent } from 'react';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { MARKDOWN_SANITIZE_SCHEMA } from './markdown-sanitize-schema';

export const REMARK_PLUGINS = [remarkGfm, remarkMath];

export const REHYPE_PLUGINS_RAW = [
  rehypeRaw,
  [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA] as [
    typeof rehypeSanitize,
    typeof MARKDOWN_SANITIZE_SCHEMA,
  ],
  rehypeKatex,
];

export const REHYPE_PLUGINS_SAFE = [rehypeKatex];

export function handleFragmentClick(event: MouseEvent<HTMLAnchorElement>, href: string): void {
  const id = href.slice(1);
  if (!id) {
    return;
  }
  const target = event.currentTarget.ownerDocument.getElementById(id);
  if (target) {
    event.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

export function computeOrderedListStyle(
  start: number | undefined,
  children: unknown,
  style: CSSProperties | undefined,
): CSSProperties | undefined {
  const startNum = typeof start === 'number' && Number.isFinite(start) ? start : 1;
  const count = Children.count(children as never);
  const maxDigits = String(startNum + Math.max(0, count - 1)).length;
  if (maxDigits < 2) {
    return style;
  }
  return { ...style, '--list-gutter': `${maxDigits + 1.5}ch` } as CSSProperties;
}

export function extractKatexSourceFromNode(node: unknown): string | undefined {
  if (!node || typeof node !== 'object') {
    return undefined;
  }
  const el = node as {
    tagName?: string;
    properties?: { encoding?: string };
    children?: Array<{ type?: string; value?: string }>;
  };
  if (el.tagName === 'annotation' && el.properties?.encoding === 'application/x-tex') {
    return el.children?.map((child) => child.value ?? '').join('') || undefined;
  }
  if (Array.isArray(el.children)) {
    for (const child of el.children) {
      const found = extractKatexSourceFromNode(child);
      if (found) {
        return found;
      }
    }
  }
  return undefined;
}
