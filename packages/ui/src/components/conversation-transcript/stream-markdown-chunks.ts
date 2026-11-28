import { useLayoutEffect, useMemo, useRef } from 'react';

interface HtmlNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HtmlNode[];
}

/** Decorates appended rendered text only. Markdown code payloads remain plain text for CodeBlock. */
export function streamMarkdownChunks(
  previous: ReadonlyMap<string, string>,
  current: Map<string, string>,
) {
  return (tree: HtmlNode) => {
    const visit = (parent: HtmlNode, path: string) => {
      if (!parent.children || parent.tagName === 'pre' || parent.tagName === 'code') {
        return;
      }
      parent.children = parent.children.flatMap((node, index): HtmlNode[] => {
        const key = `${path}.${index}`;
        if (node.type !== 'text' || !node.value) {
          visit(node, key);
          return [node];
        }
        const value = node.value;
        current.set(key, value);
        const before = previous.get(key) ?? '';
        if (value === before || !value.startsWith(before) || !value.trim()) {
          return [node];
        }
        const suffix = value.slice(before.length);
        return [
          ...(before ? [{ type: 'text', value: before }] : []),
          {
            type: 'element',
            tagName: 'span',
            properties: {
              'data-stream-chunk': '',
              className: [
                'motion-safe:animate-[baton-stream-chunk_var(--baton-duration-overlay)_ease-out]',
              ],
            },
            children: [{ type: 'text', value: suffix }],
          },
        ];
      });
    };
    visit(tree, 'root');
  };
}

export function useStreamMarkdownChunks(text: string, streaming: boolean) {
  const previous = useRef(new Map<string, string>());
  const frame = useMemo(() => {
    const current = new Map<string, string>();
    return { text, current, plugin: () => streamMarkdownChunks(previous.current, current) };
  }, [text]);
  useLayoutEffect(() => {
    previous.current = streaming ? frame.current : new Map();
  }, [frame, streaming]);
  return useMemo(() => (streaming ? [frame.plugin] : undefined), [frame, streaming]);
}
