interface MarkdownNode {
  type: string;
  value?: string;
  url?: string;
  children?: MarkdownNode[];
}

const pathInText = /(?:file:\/\/|\/|\.\/|[\p{L}\p{N}_.@-]+\/)[^\s<>"'`，。；：！？、【】《》]+/giu;
const skip = new Set(['link', 'linkReference', 'code', 'html', 'image', 'imageReference']);

function pathHref(value: string): string | undefined {
  if (/^file:\/\/(?:localhost)?\/(?!\/)/i.test(value)) {
    return value;
  }
  if (/^(?:\/(?!\/)[^/]+\/|\.\/|[\p{L}\p{N}_.@-]+\/)/u.test(value) && !value.includes('://')) {
    return value;
  }
  return undefined;
}

function linksInText(value: string): MarkdownNode[] {
  const nodes: MarkdownNode[] = [];
  let previous = 0;
  for (const match of value.matchAll(pathInText)) {
    const index = match.index;
    if (index > 0 && /[\p{L}\p{N}_@.:/\\-]/u.test(value.charAt(index - 1))) {
      continue;
    }
    const text = match[0].replace(/[.,;!?\])}]+$/u, '');
    const href = pathHref(text);
    if (!href) {
      continue;
    }
    if (index > previous) {
      nodes.push({ type: 'text', value: value.slice(previous, index) });
    }
    nodes.push({ type: 'link', url: href, children: [{ type: 'text', value: text }] });
    previous = index + text.length;
  }
  if (previous < value.length) {
    nodes.push({ type: 'text', value: value.slice(previous) });
  }
  return nodes;
}

/** Adds clickable references to resource paths in prose and inline code. */
export function remarkResourcePaths() {
  const visit = (node: MarkdownNode): void => {
    if (!skip.has(node.type) && node.children) {
      node.children = node.children.flatMap((child) => {
        if (child.type === 'text' && child.value) {
          return linksInText(child.value);
        }
        if (child.type === 'inlineCode' && child.value) {
          const href = pathHref(child.value);
          if (href) {
            return [{ type: 'link', url: href, children: [child] }];
          }
        }
        visit(child);
        return [child];
      });
    }
  };
  return visit;
}
