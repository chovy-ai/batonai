import {
  Children,
  type ComponentProps,
  type CSSProperties,
  createElement,
  type MouseEvent,
} from 'react';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { MARKDOWN_SANITIZE_SCHEMA } from './markdown-sanitize-schema';

export function createOffsetHeading(level: 1 | 2 | 3 | 4 | 5 | 6, headingLevelOffset: number) {
  return ({ children, ...rest }: ComponentProps<'h1'>) => {
    const lvl = headingLevelOffset > 0 ? Math.min(6, level + headingLevelOffset) : undefined;
    return createElement(`h${level}`, lvl ? { ...rest, 'aria-level': lvl } : rest, children);
  };
}

export function createMarkdownInputRenderer(
  onToggleTask?: (taskIndex: number, checked: boolean) => void,
) {
  let taskCounter = 0;
  return ({
    type,
    checked,
    disabled,
    'aria-label': ariaLabel,
    ...rest
  }: ComponentProps<'input'>) => {
    if (type !== 'checkbox') {
      return createElement('input', { type, checked, disabled, 'aria-label': ariaLabel, ...rest });
    }
    const index = taskCounter++;
    return createElement('input', {
      type: 'checkbox',
      checked: Boolean(checked),
      disabled: onToggleTask ? false : disabled,
      onChange: onToggleTask
        ? (event: { target: { checked: boolean } }) => onToggleTask(index, event.target.checked)
        : undefined,
      'aria-label': ariaLabel ?? (checked ? 'Completed task' : 'Incomplete task'),
      ...rest,
    });
  };
}

export function renderMarkdownSpan({
  className: spanClass,
  children,
  node,
  ...rest
}: ComponentProps<'span'> & { readonly node?: unknown }) {
  if (spanClass?.includes('katex')) {
    const tex = extractKatexSourceFromNode(node);
    return createElement(
      'span',
      {
        className: spanClass,
        'data-markdown-math': 'true',
        'data-markdown-copy': tex ? `$${tex}$` : undefined,
        ...rest,
      },
      children,
    );
  }
  return createElement('span', { className: spanClass, ...rest }, children);
}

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
